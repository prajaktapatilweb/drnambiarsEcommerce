import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { normalizeStateName } from "./indian-states";
import type { IOrder } from "@/models/Order";
import type { IRefund } from "@/models/Refund";

const PLATFORM_NAME = "Dr. Nambiar's";
const BRAND_AND_SELLER_FONT_SIZE = 16; // 2026 E-Commerce Rules parity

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

export interface GeneratedCreditNotePdf {
  creditNoteNumber: string;
  buffer: Buffer;
  filename: string;
  usesEmbeddedUtf8Font: boolean;
}

/**
 * Generates a sequential GST Credit Note PDF linked to the original invoice.
 * Renders the ₹ symbol using an embedded UTF-8 font when available on host.
 */
export async function generateCreditNotePdf(
  order: IOrder,
  refund: IRefund
): Promise<GeneratedCreditNotePdf> {
  const creditNoteNumber =
    refund.creditNoteNumber ?? `CN-DRAFT-${order.orderNumber}`;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`GST Credit Note ${creditNoteNumber}`);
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
  let y = height - margin;

  const ink = rgb(0.11, 0.12, 0.12);
  const muted = rgb(0.38, 0.4, 0.39);
  const border = rgb(0.84, 0.85, 0.84);
  const accent = rgb(0.02, 0.37, 0.27);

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

  page.drawText("GST CREDIT NOTE", {
    x: width - margin - 145,
    y: y - 16,
    size: 14,
    font: boldFont,
    color: ink,
  });

  y -= 58;
  page.drawText(`GSTIN: ${order.sellerSnapshot.gstin || "[Pending client]"}`, {
    x: margin,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });
  page.drawText(`Credit Note No: ${creditNoteNumber}`, {
    x: width - margin - 200,
    y,
    size: 9.5,
    font: regularFont,
    color: ink,
  });

  y -= 14;
  page.drawText(
    `Original Invoice: ${order.invoiceNumber ?? "—"}`,
    { x: margin, y, size: 9.5, font: regularFont, color: ink }
  );
  page.drawText(`Order No: ${order.orderNumber}`, {
    x: width - margin - 200,
    y,
    size: 9.5,
    font: regularFont,
    color: ink,
  });

  y -= 14;
  const issuedDate = (refund.processedAt ?? refund.createdAt).toLocaleDateString(
    "en-IN",
    { day: "2-digit", month: "short", year: "numeric" }
  );
  page.drawText(`Refund Ref: ${refund.razorpayRefundId ?? "—"}`, {
    x: margin,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });
  page.drawText(`Date: ${issuedDate}`, {
    x: width - margin - 200,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });

  y -= 20;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 0.75,
    color: border,
  });
  y -= 22;

  const addr = order.shippingAddressSnapshot;
  page.drawText("Issued To:", { x: margin, y, size: 9.5, font: boldFont, color: ink });
  y -= 13;
  page.drawText(addr.recipient, { x: margin, y, size: 9.5, font: regularFont, color: ink });
  y -= 12;
  page.drawText(`${addr.city}, ${addr.state} - ${addr.pincode}`, {
    x: margin,
    y,
    size: 9,
    font: regularFont,
    color: muted,
  });

  // Proportional GST split for the refunded gross amount (integer paise math).
  const isIntraState =
    Boolean(order.sellerSnapshot.state) &&
    normalizeStateName(order.sellerSnapshot.state) === normalizeStateName(addr.state);
  const grandTotal = Math.max(1, order.grandTotalPaise);
  const refundTaxPaise = Math.round(
    (refund.amountPaise * order.totalTaxPaise) / grandTotal
  );
  const refundTaxablePaise = refund.amountPaise - refundTaxPaise;
  const refundCgstPaise = isIntraState ? Math.floor(refundTaxPaise / 2) : 0;
  const refundSgstPaise = isIntraState ? refundTaxPaise - refundCgstPaise : 0;
  const refundIgstPaise = isIntraState ? 0 : refundTaxPaise;

  y -= 30;
  page.drawText("Refund Details", {
    x: margin,
    y,
    size: 10.5,
    font: boldFont,
    color: ink,
  });
  y -= 16;
  page.drawText(`Type: ${refund.type.replace("_", " ").toUpperCase()}`, {
    x: margin,
    y,
    size: 9.5,
    font: regularFont,
    color: ink,
  });
  y -= 14;
  page.drawText(`Reason: ${refund.reason.slice(0, 120)}`, {
    x: margin,
    y,
    size: 9.5,
    font: regularFont,
    color: muted,
  });

  y -= 32;
  const labelX = margin;
  const valueX = width - margin - 140;

  const drawRow = (label: string, value: string, bold = false) => {
    page.drawText(label, {
      x: labelX,
      y,
      size: bold ? 10.5 : 9.5,
      font: bold ? boldFont : regularFont,
      color: bold ? ink : muted,
    });
    page.drawText(value, {
      x: valueX,
      y,
      size: bold ? 10.5 : 9.5,
      font: bold ? boldFont : regularFont,
      color: ink,
    });
    y -= bold ? 20 : 15;
  };

  drawRow(
    "Taxable Refund Value:",
    formatMoney(refundTaxablePaise, usesEmbeddedUtf8Font)
  );
  if (isIntraState) {
    drawRow("CGST Adjustment:", formatMoney(refundCgstPaise, usesEmbeddedUtf8Font));
    drawRow("SGST Adjustment:", formatMoney(refundSgstPaise, usesEmbeddedUtf8Font));
  } else {
    drawRow("IGST Adjustment:", formatMoney(refundIgstPaise, usesEmbeddedUtf8Font));
  }
  drawRow(
    "Total Refund (GST incl.):",
    formatMoney(refund.amountPaise, usesEmbeddedUtf8Font),
    true
  );

  page.drawText(
    "This is a computer-generated GST Credit Note issued against the referenced original tax invoice.",
    {
      x: margin,
      y: 42,
      size: 7.5,
      font: regularFont,
      color: muted,
    }
  );

  const bytes = await pdfDoc.save();
  const safeName = creditNoteNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
  return {
    creditNoteNumber,
    buffer: Buffer.from(bytes),
    filename: `${safeName}.pdf`,
    usesEmbeddedUtf8Font,
  };
}

export async function saveCreditNotePdfToDisk(
  pdf: GeneratedCreditNotePdf
): Promise<string> {
  const outputDir =
    process.env.INVOICE_STORAGE_DIR?.trim() ||
    path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "credit-notes");
  await mkdir(outputDir, { recursive: true });
  const filePath = path.join(/*turbopackIgnore: true*/ outputDir, pdf.filename);
  await writeFile(filePath, pdf.buffer);
  return filePath;
}
