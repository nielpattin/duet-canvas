import { chromium } from "@playwright/test";

// Reads the display and editing text DOM the reference tldraw app builds. Run
// with the parity server up: bun run parity:text
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
await page.goto("http://127.0.0.1:5859/");
await page.waitForSelector(".tl-shape");

const display = await page.evaluate(() => {
  const pick = (root: Element) => {
    const el = root.querySelector<HTMLElement>(".tl-text-content");
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      text: (el.textContent ?? "").trim().slice(0, 80),
      html: el.outerHTML.slice(0, 600),
      style: {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        whiteSpace: style.whiteSpace,
        color: style.color,
        textAlign: style.textAlign,
      },
    };
  };
  const shapes = [...document.querySelectorAll<HTMLElement>(".tl-shape")];
  return shapes
    .map((shape) => {
      const label = (shape.textContent ?? "").trim().slice(0, 40);
      if (!/^(A note|An agent text block|Why is this blue\?)/.test(label)) return null;
      const wrapper = shape.querySelector<HTMLElement>(".tl-text-label");
      const content = pick(shape);
      if (!content) return null;
      const wrapperStyle = wrapper ? getComputedStyle(wrapper) : null;
      return {
        shape: shape.getAttribute("data-shape-id"),
        label,
        wrapperPadding: wrapperStyle?.padding,
        content,
      };
    })
    .filter((entry) => entry !== null);
});

const edit = async (label: RegExp) => {
  const shape = page.locator(".tl-shape").filter({ hasText: label }).first();
  const box = await shape.boundingBox();
  if (!box) return null;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(500);
  const result = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".tl-text-input .ProseMirror");
    if (!el) return null;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      className: el.className,
      contenteditable: el.getAttribute("contenteditable"),
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
      style: {
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        padding: style.padding,
        whiteSpace: style.whiteSpace,
      },
      html: el.outerHTML.slice(0, 600),
    };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  return result;
};

const editingText = await edit(/An agent text block/);
const editingNote = await edit(/^A note$/);

console.log(JSON.stringify({ display, editingText, editingNote }, null, 2));
await browser.close();
