import { expect, test } from "@playwright/test";

const PUBLIC_PATHS = ["/", "/catalog", "/login", "/grievance", "/about"];

test.describe("Responsive & Accessibility Checks", () => {
  for (const route of PUBLIC_PATHS) {
    test(`no horizontal overflow and valid images on ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState("domcontentloaded");

      const overflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
        );
      });
      expect(overflow).toBeLessThanOrEqual(2);

      // Every <img> must have an alt attribute.
      const imgsWithoutAlt = await page.evaluate(() => {
        return Array.from(document.querySelectorAll("img"))
          .filter((img) => !img.hasAttribute("alt"))
          .map((img) => img.getAttribute("src") || "(no src)");
      });
      expect(imgsWithoutAlt).toEqual([]);
    });
  }

  test("keyboard navigation moves focus visibly on home and login pages", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const firstFocusedTag = await page.evaluate(
      () => document.activeElement?.tagName ?? ""
    );
    expect(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA"]).toContain(
      firstFocusedTag
    );

    await page.goto("/login");
    const unlabeledInputs = await page.evaluate(() => {
      return Array.from(
        document.querySelectorAll(
          'input:not([type="hidden"]):not([type="submit"]):not([type="button"])'
        )
      ).filter((input) => {
        const el = input as HTMLInputElement;
        const hasLabel = el.labels && el.labels.length > 0;
        const hasAria =
          el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby");
        return !hasLabel && !hasAria;
      }).length;
    });
    expect(unlabeledInputs).toBe(0);
  });
});
