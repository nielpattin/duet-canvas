import { expect, test } from "@playwright/test";

// The first fixture is the seeded gallery. Add cases here only when the same
// scene exists in the new engine; a golden that cannot be produced is not parity.
const VIEWPORTS = [
  { name: "1700x900", width: 1700, height: 900 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1280x800", width: 1280, height: 800 },
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const viewport of VIEWPORTS) {
    test(`gallery ${theme} ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.emulateMedia({ colorScheme: theme });
      await page.addInitScript((colorScheme) => {
        const key = "TLDRAW_USER_DATA_v3";
        let data: { version?: number; user?: Record<string, unknown> } = {};
        try {
          data = JSON.parse(localStorage.getItem(key) ?? "{}");
        } catch {
          // keep the defaults
        }
        data.version = 13;
        data.user = { id: "parity", ...data.user, colorScheme };
        localStorage.setItem(key, JSON.stringify(data));
        // Fix the camera and page too: the default camera can shift by a
        // fraction of a pixel when the fixture's derived bounds change.
        localStorage.setItem(
          "duet-canvas:session",
          JSON.stringify({
            version: 1,
            currentPageId: "page:page",
            isGridMode: true,
            isToolLocked: false,
            pageStates: [
              {
                pageId: "page:page",
                camera: { x: 0, y: 0, z: 1 },
                selectedShapeIds: [],
                focusedGroupId: null,
              },
            ],
          }),
        );
      }, theme);
      await page.goto("/");
      await page.waitForSelector(".tl-container", { timeout: 30_000 });
      await page.waitForFunction(() => document.fonts.status === "loaded");
      await page.waitForFunction(() => [...document.images].every((image) => image.complete));
      await page.addStyleTag({
        content:
          "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
      });
      await page.waitForTimeout(750);
      await expect(page).toHaveScreenshot(`gallery-${theme}-${viewport.name}.png`);
    });
  }
}
