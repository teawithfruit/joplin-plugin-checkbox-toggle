import { expect, test, type Page } from "@playwright/test";

// The preview at phone width: layout and touch, the things that change on
// mobile. Playwright emulates a phone browser, not the Android/iOS webview, so
// this catches overflow and tap-target regressions, not API support.
const NOTE = [
  "## Deep",
  "- [ ] level 0",
  "    - [ ] level 1",
  "        - [ ] level 2",
  "            - [ ] level 3",
  "                - [ ] level 4",
  "",
  "## Flat",
  "- [x] done item",
  "- [ ] open item",
].join("\n");

async function mount(page: Page) {
  await page.goto(new URL("./fixtures/preview.html", import.meta.url).href);
  await page.evaluate((note) => window.mountPreview(note), NOTE);
}

test("nothing overflows horizontally at phone width", async ({ page }) => {
  await mount(page);
  const overflow = await page.evaluate(
    () =>
      Math.max(
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      ) - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("tapping a toggle hides the done items", async ({ page }) => {
  await mount(page);
  const done = page.locator("li", { hasText: "done item" });
  await page.locator("button.chx-toggle").last().tap();
  await expect(done).toBeHidden();
});

test("toggle and copy are at least 24x24 touch targets", async ({ page }) => {
  await mount(page);
  const boxes = await page
    .locator(".chx-toolbar button")
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getBoundingClientRect().toJSON()),
    );
  expect(boxes.length).toBeGreaterThan(0);
  for (const box of boxes) {
    // WCAG 2.2 AA target size (minimum), 2.5.8.
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
});
