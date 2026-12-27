/**
 * Idempotent local development seed script with PLACEHOLDER catalog data.
 *
 * Usage:
 *   npx tsx scripts/seed.ts
 *
 * NOTE: All licence numbers, HSN codes, GST %, prices, ingredients, and batch dates
 * below are PLACEHOLDERS for local testing only — Pending client confirmation (docs/QUESTIONS.md).
 * Copy intentionally avoids any prohibited Drugs & Magic Remedies Act claims.
 */
import mongoose from "mongoose";
import {
  Batch,
  Category,
  Coupon,
  DeliveryCharge,
  PriceHistory,
  Product,
  Variant,
} from "../src/models";

const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/drnambiar?replicaSet=rs0";

async function seed() {
  mongoose.set("sanitizeFilter", true);
  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB for seeding.");

  const oilsCategory = await Category.findOneAndUpdate(
    { slug: "ayurvedic-oils" },
    {
      $setOnInsert: {
        slug: "ayurvedic-oils",
        name: "Ayurvedic Oils",
        description: "Placeholder category for traditional herbal oil preparations.",
        sortOrder: 1,
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  const teasCategory = await Category.findOneAndUpdate(
    { slug: "herbal-teas" },
    {
      $setOnInsert: {
        slug: "herbal-teas",
        name: "Herbal Teas",
        description: "Placeholder category for herbal tea blends.",
        sortOrder: 2,
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  const launchProducts = [
    {
      slug: "ortho-myline-oil",
      sku: "DN-ORTHO-100",
      categoryId: oilsCategory._id,
      name: "Ortho Myline Oil",
      description:
        "Placeholder description for Ortho Myline external-use herbal oil. Pending client approved copy (no rheumatism or disease-treatment claims).",
      productType: "ayurvedic_medicine" as const,
      status: "draft" as const,
      manufacturer: "Dr. Nambiar (Placeholder Manufacturer)",
      licenceNumber: "PENDING-CLIENT-LICENCE",
      ingredients: [{ name: "Placeholder Herbal Base Oil", quantity: "100 ml" }],
      dosage: "For external application as directed on pack (placeholder).",
      warnings: "For external use only. Pending client label text.",
      countryOfOrigin: "India",
      hsnCode: "PENDING",
      gstPercent: 12,
      mrpPaise: 59900,
      salePricePaise: 54900,
      allowCouponOnSale: false,
      variantLabel: "100 ml Bottle",
      weightGrams: 150,
      batchNumber: "OM-SEED-001",
      stockQty: 50,
    },
    {
      slug: "detox-tea",
      sku: "DN-DETOX-100",
      categoryId: teasCategory._id,
      name: "Detox Tea",
      description:
        "Placeholder description for Detox Tea herbal infusion. Pending client approved copy (no weight-loss or disease-treatment claims).",
      productType: "food" as const,
      status: "draft" as const,
      manufacturer: "Dr. Nambiar (Placeholder Manufacturer)",
      licenceNumber: "PENDING-CLIENT-FSSAI-OR-AYUSH",
      ingredients: [{ name: "Placeholder Herbal Tea Blend", quantity: "100 g" }],
      dosage: "Steep in hot water as directed on pack (placeholder).",
      warnings: "Store in a cool, dry place. Pending client label text.",
      countryOfOrigin: "India",
      hsnCode: "PENDING",
      gstPercent: 5,
      mrpPaise: 39900,
      salePricePaise: null,
      allowCouponOnSale: true,
      variantLabel: "100 g Pack",
      weightGrams: 120,
      batchNumber: "DT-SEED-001",
      stockQty: 80,
    },
    {
      slug: "herbal-wellness-tea-placeholder",
      sku: "DN-TEA2-100",
      categoryId: teasCategory._id,
      name: "Second Herbal Tea (Placeholder)",
      description:
        "Placeholder record for the second launch tea. Exact product name, classification, and approved copy pending client.",
      productType: "food" as const,
      status: "draft" as const,
      manufacturer: "Dr. Nambiar (Placeholder Manufacturer)",
      licenceNumber: "PENDING-CLIENT-FSSAI-OR-AYUSH",
      ingredients: [{ name: "Placeholder Botanical Blend", quantity: "100 g" }],
      dosage: "Steep in hot water as directed on pack (placeholder).",
      warnings: "Pending client label text.",
      countryOfOrigin: "India",
      hsnCode: "PENDING",
      gstPercent: 5,
      mrpPaise: 34900,
      salePricePaise: null,
      allowCouponOnSale: true,
      variantLabel: "100 g Pack",
      weightGrams: 120,
      batchNumber: "T2-SEED-001",
      stockQty: 60,
    },
  ];

  const mfgDate = new Date("2026-11-01T00:00:00.000Z");
  const expiryDate = new Date("2028-10-31T00:00:00.000Z");

  for (const item of launchProducts) {
    const product = await Product.findOneAndUpdate(
      { slug: item.slug },
      {
        $setOnInsert: {
          slug: item.slug,
          sku: item.sku,
          categoryId: item.categoryId,
          name: item.name,
          description: item.description,
          productType: item.productType,
          status: item.status,
          approvedBy: null,
          approvedAt: null,
          manufacturer: item.manufacturer,
          licenceNumber: item.licenceNumber,
          ingredients: item.ingredients,
          dosage: item.dosage,
          warnings: item.warnings,
          countryOfOrigin: item.countryOfOrigin,
          hsnCode: item.hsnCode,
          gstPercent: item.gstPercent,
          mrpPaise: item.mrpPaise,
          salePricePaise: item.salePricePaise,
          allowCouponOnSale: item.allowCouponOnSale,
          images: [],
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    const variant = await Variant.findOneAndUpdate(
      { sku: `${item.sku}-STD` },
      {
        $setOnInsert: {
          productId: product._id,
          sku: `${item.sku}-STD`,
          label: item.variantLabel,
          mrpPaise: item.mrpPaise,
          salePricePaise: item.salePricePaise,
          weightGrams: item.weightGrams,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    await Batch.findOneAndUpdate(
      { variantId: variant._id, batchNumber: item.batchNumber },
      {
        $setOnInsert: {
          productId: product._id,
          variantId: variant._id,
          batchNumber: item.batchNumber,
          mfgDate,
          expiryDate,
          stockQty: item.stockQty,
          reservedQty: 0,
          lowStockThreshold: 10,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    const existingHistory = await PriceHistory.countDocuments({
      productId: product._id,
      variantId: null,
    });
    if (existingHistory === 0) {
      await PriceHistory.create({
        productId: product._id,
        variantId: null,
        mrpPaise: item.mrpPaise,
        salePricePaise: item.salePricePaise,
        effectivePricePaise:
          item.salePricePaise !== null && item.salePricePaise < item.mrpPaise
            ? item.salePricePaise
            : item.mrpPaise,
        changedBy: "seed-script",
        changedAt: new Date(),
      });
    }
  }

  await Coupon.findOneAndUpdate(
    { code: "WELCOME10" },
    {
      $setOnInsert: {
        code: "WELCOME10",
        type: "percent",
        value: 10,
        minOrderPaise: 50000,
        maxDiscountPaise: 15000,
        startsAt: new Date("2026-12-01T00:00:00.000Z"),
        endsAt: new Date("2027-12-31T23:59:59.000Z"),
        usageLimit: 1000,
        usedCount: 0,
        perUserLimit: 1,
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  await DeliveryCharge.findOneAndUpdate(
    { zone: "Pan-India Default" },
    {
      $setOnInsert: {
        zone: "Pan-India Default",
        state: null,
        pincodePrefix: null,
        feePaise: 7000,
        freeAbovePaise: 99900,
        isActive: true,
        updatedBy: "seed-script",
      },
    },
    { upsert: true, new: true }
  );

  console.log("Seed completed successfully (placeholder data only).");
  await mongoose.disconnect();
}

seed().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
