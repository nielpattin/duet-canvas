import { chromium } from "@playwright/test";

// Reads the arrow paths the reference tldraw app actually paints. Run with
// the parity server up: bun run parity:arrows
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
await page.goto("http://127.0.0.1:5859/");
await page.waitForSelector(".tl-shape");

const arrows = await page.evaluate(() => {
  const result: Array<{
    id: string | null;
    label: string;
    rect: { x: number; y: number; w: number; h: number };
    paths: string[];
  }> = [];
  for (const el of document.querySelectorAll<HTMLElement>(".tl-shape")) {
    const label = (el.textContent ?? "").trim();
    if (!/^(straight|elbow)$/.test(label)) continue;
    const rect = el.getBoundingClientRect();
    result.push({
      id: el.getAttribute("data-shape-id"),
      label,
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
      paths: [...el.querySelectorAll("path")]
        .map((path) => path.getAttribute("d") ?? "")
        .filter(Boolean),
    });
  }
  return result;
});

console.log(JSON.stringify(arrows, null, 2));
await browser.close();
