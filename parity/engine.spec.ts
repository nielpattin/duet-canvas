import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

// A regression gate for the canvas-only renderer against the committed
// reference crop. Strict parity gates live in PARITY_SPEC.md; this test keeps
// the measured drift from getting worse while the renderer is being built.
const crop = { x: 60, y: 60, width: 640, height: 390 };

test("engine fixture stays within the measured canvas drift", async ({ page }) => {
  await page.goto("/engine.html");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const engine = await page.screenshot({ clip: crop });
  const reference = readFileSync(
    resolve(import.meta.dirname, "goldens/gallery-light-1700x900.png"),
  );
  const metrics = await page.evaluate(
    async ({ engineB64, referenceB64, width, height }) => {
      const load = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const engineImage = await load(engineB64);
      const referenceImage = await load(referenceB64);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      context.drawImage(engineImage, 0, 0);
      const enginePixels = context.getImageData(0, 0, width, height).data;
      context.clearRect(0, 0, width, height);
      context.drawImage(referenceImage, -60, -60);
      const referencePixels = context.getImageData(0, 0, width, height).data;
      let total = 0;
      let over16 = 0;
      let over32 = 0;
      for (let i = 0; i < enginePixels.length; i += 4) {
        const delta =
          (Math.abs(enginePixels[i]! - referencePixels[i]!) +
            Math.abs(enginePixels[i + 1]! - referencePixels[i + 1]!) +
            Math.abs(enginePixels[i + 2]! - referencePixels[i + 2]!)) /
          3;
        total += delta;
        if (delta > 16) over16++;
        if (delta > 32) over32++;
      }
      const pixels = width * height;
      return {
        mean: total / pixels,
        over16: (over16 / pixels) * 100,
        over32: (over32 / pixels) * 100,
      };
    },
    {
      engineB64: `data:image/png;base64,${engine.toString("base64")}`,
      referenceB64: `data:image/png;base64,${reference.toString("base64")}`,
      width: crop.width,
      height: crop.height,
    },
  );
  console.log("engine canvas drift", metrics);
  expect(metrics.mean).toBeLessThan(8);
  expect(metrics.over16).toBeLessThan(9);
  expect(metrics.over32).toBeLessThan(6);
});

test("mark selection creates a region, a pink note and an ask badge", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  await page.mouse.click(200, 150);
  await page.keyboard.press("Control+m");
  await expect(page.locator(".engine-canvas")).toHaveAttribute("data-selected-types", "note");
  await expect(page.locator('[data-open-marks="1"]')).toBeVisible();
  await expect(page.locator("[data-ask-badge]")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("chrome changes tools, pages, zoom, theme and tool lock", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  const root = page.locator(".engine-canvas").first();
  await page.locator('[data-tool="arrow"]').click();
  await expect(page.locator('[data-tool="arrow"]')).toHaveCSS(
    "background-color",
    "rgb(231, 245, 255)",
  );
  await page.mouse.move(700, 100);
  await page.mouse.down();
  await page.mouse.move(760, 160, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('[data-tool="select"]')).toHaveCSS(
    "background-color",
    "rgb(231, 245, 255)",
  );
  await page.locator("[data-engine-topbar] button").first().click();
  await page.locator("[data-engine-menu]").getByText("Tool lock").click();
  await page.locator('[data-tool="arrow"]').click();
  await page.mouse.move(800, 100);
  await page.mouse.down();
  await page.mouse.move(850, 150, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('[data-tool="arrow"]')).toHaveCSS(
    "background-color",
    "rgb(231, 245, 255)",
  );
  await expect(page.locator("[data-tool-lock]")).toHaveAttribute("aria-pressed", "true");
  await page.locator("[data-engine-zoom] button").nth(2).click();
  await expect(page.locator("[data-engine-zoom] button").nth(1)).toHaveText("120%");
  await page.locator("[data-engine-topbar] button").first().click();
  await page.locator("[data-engine-menu]").getByText("Dark", { exact: true }).click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.locator("[data-engine-topbar] button").first().click();
  await page.locator("[data-engine-menu]").getByText("Keyboard shortcuts").click();
  await expect(page.locator("[data-engine-help]")).toBeVisible();
  await page.locator("[data-engine-help]").getByText("Close").click();
  await page.locator("[data-engine-topbar] button").first().click();
  await page.locator("[data-engine-menu]").getByText("New page").click();
  await expect(page.getByLabel("Page")).toHaveValue(/page:/);
  await expect(page.getByLabel("Page").locator("option:checked")).toHaveText("Page 3");
});

test("the style panel applies a colour to the selection", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  await page.mouse.click(200, 150);
  const panel = page.locator("[data-style-panel]");
  await expect(panel).toBeVisible();
  await panel.locator('[data-style-color="red"]').click();
  await page.mouse.click(1600, 40);
  await expect(page.locator('.engine-canvas svg [stroke="#e03131"]')).not.toHaveCount(0);
  await page.keyboard.press("Control+z");
});

test("line selects its shape and highlight stays active", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  const root = page.locator(".engine-canvas").first();
  await page.keyboard.press("l");
  await page.mouse.move(700, 100);
  await page.mouse.down();
  await page.mouse.move(760, 160, { steps: 4 });
  await page.mouse.up();
  await expect(root).toHaveAttribute("data-selected-types", "line");
  await page.keyboard.press("Control+z");

  await page.keyboard.press("g");
  await page.mouse.move(700, 100);
  await page.mouse.down();
  await page.mouse.move(760, 160, { steps: 4 });
  await page.mouse.up();
  await expect(root).toHaveAttribute("data-current-tool", "highlight");
  await expect(root).toHaveAttribute("data-selected-ids", "");
  await page.keyboard.press("Control+z");
});

test("arrow tool creates a bound arrow with terminal handles", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  const root = page.locator(".engine-canvas").first();
  await page.keyboard.press("a");
  await page.mouse.move(200, 165);
  await page.mouse.down();
  await page.mouse.move(540, 165, { steps: 5 });
  await page.mouse.up();
  await expect(root).toHaveAttribute("data-selected-ids", /shape:/);
  await expect(page.locator("[data-arrow-start]")).toBeVisible();
  const endHandle = page.locator("[data-arrow-end]");
  await expect(endHandle).toBeVisible();
  const endX = Number(await endHandle.getAttribute("cx"));
  const endY = Number(await endHandle.getAttribute("cy"));
  await page.mouse.move(endX, endY);
  await page.mouse.down();
  await page.mouse.move(500, 400, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await endHandle.getAttribute("cy"))).toBeGreaterThan(250);
  await page.keyboard.press("Control+z");
  const middle = page.locator("[data-arrow-middle]");
  await expect(middle).toBeVisible();
  await page.mouse.move(
    Number(await middle.getAttribute("cx")),
    Number(await middle.getAttribute("cy")),
  );
  await page.mouse.down();
  await page.mouse.move(360, 260, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await middle.getAttribute("cy"))).toBeGreaterThan(200);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
});

test("clipboard and the context menu act on the selection", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  const root = page.locator(".engine-canvas").first();
  await page.mouse.click(200, 150);
  const selectedRect = page.locator(".engine-selection rect").first();
  const originalX = Number(await selectedRect.getAttribute("x"));
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await expect.poll(async () => Number(await selectedRect.getAttribute("x"))).toBe(originalX + 20);
  await page.keyboard.press("Control+z");
  await page.mouse.click(200, 150);
  await page.mouse.click(200, 150, { button: "right" });
  const menu = page.locator("[data-context-menu]");
  await expect(menu).toBeVisible();
  await menu.getByText("Duplicate").click();
  await expect.poll(async () => Number(await selectedRect.getAttribute("x"))).toBe(originalX + 20);
  await page.keyboard.press("Control+z");
  await page.mouse.click(200, 150);
  await page.mouse.click(200, 150, { button: "right" });
  await page.locator("[data-context-menu]").getByText("Delete").click();
  await expect(root).toHaveAttribute("data-selected-ids", "");
  await page.keyboard.press("Control+z");
});

test("select, marquee, drag and undo work on the fixture", async ({ page }) => {
  await page.goto("/engine.html");
  await page.waitForTimeout(300);
  const root = page.locator(".engine-canvas").first();
  await page.mouse.click(200, 150);
  await expect(root).toHaveAttribute("data-selected-ids", /shape:/);
  const selectedRect = page.locator(".engine-selection rect").first();
  const beforeX = Number(await selectedRect.getAttribute("x"));
  await page.mouse.move(200, 150);
  await page.mouse.down();
  await page.mouse.move(240, 180, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await selectedRect.getAttribute("x")))
    .toBeGreaterThan(beforeX);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => Number(await selectedRect.getAttribute("x"))).toBe(beforeX);

  await page.mouse.move(320, 240);
  await page.mouse.down();
  await page.mouse.move(360, 270, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number(await selectedRect.getAttribute("width"))).toBe(280);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => Number(await selectedRect.getAttribute("width"))).toBe(240);

  await page.mouse.move(200, 66);
  await page.mouse.down();
  await page.mouse.move(240, 120, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await root.getAttribute("data-selected-rotation")))
    .not.toBe(0);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => Number(await root.getAttribute("data-selected-rotation"))).toBe(0);

  await page.mouse.dblclick(500, 400);
  await expect(root).toHaveAttribute("data-editing-id", /shape:/);
  await page.locator(".ProseMirror").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Edited note");
  await page.keyboard.press("Escape");
  await expect(root).toHaveAttribute("data-editing-id", "");
  await expect(page.locator(".engine-canvas")).toContainText("Edited note");

  await page.mouse.dblclick(850, 330);
  const captionEditor = page.locator("[data-caption-editor]");
  await expect(captionEditor).toBeVisible();
  await captionEditor.fill("Edited caption");
  await page.keyboard.press("Escape");
  await expect(page.locator(".engine-canvas")).toContainText("Edited caption");

  await page.mouse.click(1600, 600);
  await expect(root).toHaveAttribute("data-selected-ids", "");
  await page.mouse.move(50, 700);
  await page.mouse.down();
  await page.mouse.move(600, 450, { steps: 4 });
  await page.mouse.up();
  await expect(root).toHaveAttribute("data-selected-ids", /shape:/);
});
