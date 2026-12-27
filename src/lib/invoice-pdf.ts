import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { normalizeStateName } from "./indian-states";
import type { IOrder } from "@/models/Order";

const PLATFORM_NAME = "Dr. Nambiar's";
const BRAND_AND_SELLER_FONT_SIZE = 16; // 2026 E-Commerce Rules: equal font size parity

const CANDIDATE_UTF8_FONT_PATHS = [
  process.env.INVOICE_FONT_PATH?.trim() ?? "",
  "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  "C:\\Windows\\Fonts\\segoeui.ttf",
  "C:\\Windows\\Fonts\\arial.ttf",
].filter((p) => p.length > 0);

function findUtf8FontBytes(): Buffer | null {
  for (const fontPath of CANDIDATE_UTF8_FONT_PATHS) {
    try {
      if (existsSync(fontPath)) {
        return readFileSync(fontPath);
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function formatMoney(paise: number, useRupeeSymbol: boolean): string {
  const safe = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  const rupees = Math.floor(Math.abs(safe) / 100);
  const rem = Math.abs(safe) % 100;
  const sign = safe < 0 ? "-" : "";
  const prefix = useRupeeSymbol ? "₹" : "INR ";
  return `${sign}${prefix}${rupees.toLocaleString("en-IN")}.${String(rem).padStart(2, "0")}`;
}

export interface GeneratedInvoicePdf {
  invoiceNumber: string;
  buffer: Buffer;
  filename: string;
  usesEmbeddedUtf8Font: boolean;
}

/**
 * Generates a GST-inclusive Tax Invoice PDF using pdf-lib with an embedded UTF-8 font
 * for the ₹ symbol (falls back to "INR " only if no UTF-8 TTF font is present on host).
 * Ensures Seller Name is rendered in the exact same font size as the Platform Name.
 */
export async function generateOrderInvoicePdf(
  order: IOrder
): Promise<GeneratedInvoicePdf> {
  const invoiceNumber = order.invoiceNumber ?? `DRAFT-${order.orderNumber}`;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Tax Invoice ${invoiceNumber}`);
  pdfDoc.setAuthor(PLATFORM_NAME);

  const fontBytes = findUtf8FontBytes();
  let regularFont: PDFFont;
  let boldFont: PDFFont;
  let usesEmbeddedUtf8Font = false;

  if (fontBytes) {
    pdfDoc.registerFontkit(fontkit);
    regularFont = await pdfDoc.embedFont(fontBytes, { subset: true });
    boldFont = regularFont;
    usesEmbeddedUtf8Font = true;
  } else {
    regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  }

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const margin = 40;
  const contentWidth = width - margin * 2;
  let y = height - margin;

  const ink = rgb(0.11, 0.12, 0.12);
  const muted = rgb(0.38, 0.4, 0.39);
  const border = rgb(0.84, 0.85, 0.84);
  const accent = rgb(0.02, 0.37, 0.27);

  // Header: Platform name and Seller name in the EXACT SAME font size (2026 Rules parity).
  page.drawText(PLATFORM_NAME, {
    x: margin,
    y: y - BRAND_AND_SELLER_FONT_SIZE,
    size: BRAND_AND_SELLER_FONT_SIZE,
    font: boldFont,
    color: accent,
  });

  const sellerDisplayName = order.sellerSnapshot.legalName || "[Pending client]";
  page.drawText(`Seller: ${sellerDisplayName}`, {
    x: margin,
    y: y - BRAND_AND_SELLER_FONT_SIZE - 22,
    size: BRAND_AND_SELLER_FONT_SIZE,
    font: boldFont,
    color: ink,
  });

  page.drawText("TAX INVOICE", {
    x: width - margin - 115,
    y: y - 16,
    size: 16,
    font: boldFont,
    color: ink,
  });

  y -= 56;
  page.drawText(`GSTIN: ${order.sellerSnapshot.gstin || "[Pending client]"}`, {
    x: margin,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });
  page.drawText(`Invoice No: ${invoiceNumber}`, {
    x: width - margin - 180,
    y,
    size: 9.5,
    font: regularFont,
    color: ink,
  });

  y -= 14;
  page.drawText(
    `Dispatch State: ${order.sellerSnapshot.state || "[Pending client]"}`,
    { x: margin, y, size: 9.5, font: regularFont, color: muted }
  );
  page.drawText(`Order No: ${order.orderNumber}`, {
    x: width - margin - 180,
    y,
    size: 9.5,
    font: regularFont,
    color: ink,
  });

  y -= 14;
  const invoiceDate = (order.paidAt ?? order.createdAt).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  page.drawText(`Date: ${invoiceDate}`, {
    x: width - margin - 180,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });

  y -= 18;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 0.75,
    color: border,
  });
  y -= 18;

  // Shipping / Buyer Address
  const addr = order.shippingAddressSnapshot;
  page.drawText("Bill To / Ship To:", {
    x: margin,
    y,
    size: 9.5,
    font: boldFont,
    color: ink,
  });
  y -= 13;
  page.drawText(addr.recipient, { x: margin, y, size: 9.5, font: regularFont, color: ink });
  y -= 12;
  page.drawText(
    `${addr.addressLine1}${addr.addressLine2 ? `, ${addr.addressLine2}` : ""}`,
    { x: margin, y, size: 9, font: regularFont, color: muted }
  );
  y -= 12;
  page.drawText(`${addr.city}, ${addr.state} - ${addr.pincode}, ${addr.country}`, {
    x: margin,
    y,
    size: 9,
    font: regularFont,
    color: muted,
  });
  y -= 12;
  page.drawText(`Phone: ${addr.phone}`, {
    x: margin,
    y,
    size: 9,
    font: regularFont,
    color: muted,
  });

  const isIntraState =
    Boolean(order.sellerSnapshot.state) &&
    normalizeStateName(order.sellerSnapshot.state) === normalizeStateName(addr.state);

  y -= 24;

  // Line items table header
  page.drawRectangle({
    x: margin,
    y: y - 4,
    width: contentWidth,
    height: 20,
    color: rgb(0.95, 0.96, 0.95),
  });

  const cols = {
    item: margin + 6,
    hsn: margin + 210,
    qty: margin + 275,
    taxable: margin + 310,
    tax: margin + 380,
    total: margin + 455,
  };

  page.drawText("Item", { x: cols.item, y: y + 2, size: 8.5, font: boldFont, color: ink });
  page.drawText("HSN/GST", { x: cols.hsn, y: y + 2, size: 8.5, font: boldFont, color: ink });
  page.drawText("Qty", { x: cols.qty, y: y + 2, size: 8.5, font: boldFont, color: ink });
  page.drawText("Taxable", { x: cols.taxable, y: y + 2, size: 8.5, font: boldFont, color: ink });
  page.drawText(isIntraState ? "CGST+SGST" : "IGST", {
    x: cols.tax,
    y: y + 2,
    size: 8.5,
    font: boldFont,
    color: ink,
  });
  page.drawText("Total", { x: cols.total, y: y + 2, size: 8.5, font: boldFont, color: ink });

  y -= 20;

  for (const line of order.items) {
    if (y < 140) break; // Single-page safety boundary for launch catalog
    const titleText = `${line.title} (${line.variantLabel})`.slice(0, 38);
    page.drawText(titleText, { x: cols.item, y, size: 8.5, font: regularFont, color: ink });
    page.drawText(`${line.hsnCode || "—"} / ${line.gstPercent}%`, {
      x: cols.hsn,
      y,
      size: 8,
      font: regularFont,
      color: muted,
    });
    page.drawText(String(line.qty), {
      x: cols.qty,
      y,
      size: 8.5,
      font: regularFont,
      color: ink,
    });
    page.drawText(formatMoney(line.taxablePaise, usesEmbeddedUtf8Font), {
      x: cols.taxable,
      y,
      size: 8,
      font: regularFont,
      color: ink,
    });
    const taxLabel = isIntraState
      ? `${formatMoney(line.cgstPaise, usesEmbeddedUtf8Font)}+${formatMoney(line.sgstPaise, usesEmbeddedUtf8Font)}`
      : formatMoney(line.igstPaise || line.totalTaxPaise, usesEmbeddedUtf8Font);
    page.drawText(taxLabel, {
      x: cols.tax,
      y,
      size: 7.5,
      font: regularFont,
      color: muted,
    });
    page.drawText(formatMoney(line.lineTotalPaise, usesEmbeddedUtf8Font), {
      x: cols.total,
      y,
      size: 8.5,
      font: regularFont,
      color: ink,
    });

    y -= 18;
    page.drawLine({
      start: { x: margin, y: y + 6 },
      end: { x: width - margin, y: y + 6 },
      thickness: 0.4,
      color: border,
    });
  }

  y -= 12;
  const sumX = width - margin - 210;
  const valX = width - margin - 80;

  const drawSummaryRow = (label: string, value: string, bold = false) => {
    page.drawText(label, {
      x: sumX,
      y,
      size: bold ? 10 : 9,
      font: bold ? boldFont : regularFont,
      color: bold ? ink : muted,
    });
    page.drawText(value, {
      x: valX,
      y,
      size: bold ? 10 : 9,
      font: bold ? boldFont : regularFont,
      color: ink,
    });
    y -= bold ? 18 : 14;
  };

  drawSummaryRow("Subtotal (GST incl.):", formatMoney(order.subtotalPaise, usesEmbeddedUtf8Font));
  if (order.discountPaise > 0) {
    drawSummaryRow(
      `Discount${order.couponCode ? ` (${order.couponCode})` : ""}:`,
      `-${formatMoney(order.discountPaise, usesEmbeddedUtf8Font)}`
    );
  }
  drawSummaryRow(
    "Delivery Charge:",
    order.deliveryFeePaise === 0
      ? "Free"
      : formatMoney(order.deliveryFeePaise, usesEmbeddedUtf8Font)
  );
  drawSummaryRow("Taxable Value:", formatMoney(order.taxableTotalPaise, usesEmbeddedUtf8Font));
  if (isIntraState) {
    drawSummaryRow("CGST (incl.):", formatMoney(order.cgstTotalPaise, usesEmbeddedUtf8Font));
    drawSummaryRow("SGST (incl.):", formatMoney(order.sgstTotalPaise, usesEmbeddedUtf8Font));
  } else {
    drawSummaryRow("IGST (incl.):", formatMoney(order.igstTotalPaise || order.totalTaxPaise, usesEmbeddedUtf8Font));
  }
  drawSummaryRow(
    "Grand Total:",
    formatMoney(order.grandTotalPaise, usesEmbeddedUtf8Font),
    true
  );

  // Footer note
  page.drawText(
    "Prices are inclusive of all applicable GST. Prepaid order (no Cash on Delivery). This is a computer-generated invoice.",
    {
      x: margin,
      y: 42,
      size: 7.5,
      font: regularFont,
      color: muted,
    }
  );

  const bytes = await pdfDoc.save();
  const safeName = invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
  return {
    invoiceNumber,
    buffer: Buffer.from(bytes),
    filename: `${safeName}.pdf`,
    usesEmbeddedUtf8Font,
  };
}

export async function saveInvoicePdfToDisk(
  pdf: GeneratedInvoicePdf,
  outputDir = process.env.INVOICE_STORAGE_DIR?.trim() || path.join(process.cwd(), "storage", "invoices")
): Promise<string> {
  await mkdir(outputDir, { recursive: true });
  const filePath = path.join(outputDir, pdf.filename);
  await writeFile(filePath, pdf.buffer);
  return filePath;
}
