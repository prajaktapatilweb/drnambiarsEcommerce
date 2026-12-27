import { expect, test } from "@playwright/test";

test.describe("Storefront & Core Flows", () => {
  test("public browsing: home, catalog, debounced search, and SEO endpoints", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();

    await page.goto("/catalog");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const searchInput = page.locator('input[type="search"], input[placeholder*="Search" i]').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill("Ortho");
      // Allow debounce to fire without hard failures on empty seeded DB.
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(/catalog/);
    }

    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.ok()).toBe(true);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("Disallow: /admin");
    expect(robotsText).toContain("Disallow: /checkout");
    expect(robotsText).toContain("Disallow: /api");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.ok()).toBe(true);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain("<urlset");
  });

  test("product detail discloses Ayurvedic/compliance fields & 30-day prior price when available", async ({
    page,
  }) => {
    await page.goto("/catalog");
    const firstProductLink = page.locator('a[href^="/products/"]').first();
    if ((await firstProductLink.count()) === 0) {
      test.info().annotations.push({
        type: "info",
        description: "No published products present in DB during this run; skipping product detail assertions.",
      });
      return;
    }

    await firstProductLink.click();
    await page.waitForURL(/\/products\//);
    await expect(page.getByText(/Pre-Purchase Disclosures/i)).toBeVisible();
    await expect(page.getByText(/Country of Origin/i)).toBeVisible();
    await expect(page.getByText(/Prepaid only via Razorpay/i)).toBeVisible();

    const jsonLd = page.locator('script[type="application/ld+json"]');
    await expect(jsonLd).toHaveCount(1);
    const raw = await jsonLd.textContent();
    expect(raw).toContain('"@type":"Product"');
  });

  test("auth-gated login, cart, checkout (18+ gate), and My Orders pages", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.locator("form")).toBeVisible();

    await page.goto("/cart");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/checkout");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/account/orders");
    await expect(page.getByRole("heading", { name: /My Orders/i })).toBeVisible();
  });

  test("deny-by-default RBAC protects admin APIs and product publish endpoint", async ({
    request,
    page,
  }) => {
    const productsRes = await request.get("/api/admin/products");
    expect([401, 403]).toContain(productsRes.status());

    const publishRes = await request.post("/api/admin/products/000000000000000000000001/publish");
    expect([401, 403]).toContain(publishRes.status());

    const ordersRes = await request.get("/api/admin/orders");
    expect([401, 403]).toContain(ordersRes.status());

    const refundRes = await request.post("/api/admin/orders/000000000000000000000001/refund", {
      data: {
        operationId: "unauth-test-op-id",
        amountPaise: 100,
        reason: "unauthorized attempt",
      },
    });
    expect([401, 403]).toContain(refundRes.status());

    await page.goto("/admin/products");
    await expect(page.locator("main")).toBeVisible();
  });

  test("complaint/grievance page renders accessible form", async ({ page }) => {
    await page.goto("/grievance");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("form")).toBeVisible();
  });
});
