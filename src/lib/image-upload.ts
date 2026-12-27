import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION_PX = 2000;

export class ImageUploadError extends Error {
  readonly code: "UNSUPPORTED_MEDIA_TYPE" | "PAYLOAD_TOO_LARGE" | "VALIDATION_ERROR";
  readonly status: number;

  constructor(
    code: "UNSUPPORTED_MEDIA_TYPE" | "PAYLOAD_TOO_LARGE" | "VALIDATION_ERROR",
    message: string,
    status: number
  ) {
    super(message);
    this.name = "ImageUploadError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Inspects real file magic bytes to allow only JPEG, PNG, WebP, and GIF.
 * Explicitly rejects SVG (both MIME and content signatures).
 */
export function detectAllowedImageType(
  buffer: Buffer,
  declaredMime: string
): "jpeg" | "png" | "webp" | "gif" {
  const mime = declaredMime.toLowerCase().trim();
  if (mime === "image/svg+xml" || mime.includes("svg")) {
    throw new ImageUploadError("UNSUPPORTED_MEDIA_TYPE", "SVG uploads are not allowed.", 415);
  }

  // Reject SVG/XML payloads disguised under another extension or MIME type.
  const headText = buffer.subarray(0, 512).toString("utf8").toLowerCase();
  if (headText.includes("<svg") || (headText.includes("<?xml") && headText.includes("svg"))) {
    throw new ImageUploadError("UNSUPPORTED_MEDIA_TYPE", "SVG uploads are not allowed.", 415);
  }

  // JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    (buffer.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buffer.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return "gif";
  }

  throw new ImageUploadError(
    "UNSUPPORTED_MEDIA_TYPE",
    "Only real JPEG, PNG, WebP, or GIF image files are allowed.",
    415
  );
}

export function getUploadsDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim() || "./uploads";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export interface ProcessedImageResult {
  filename: string;
  publicPath: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Validates magic bytes & size, rejects SVG, re-encodes to WebP (metadata stripped) via sharp,
 * and saves with a random UUID filename under the configured uploads directory.
 */
export async function processAndSaveProductImage(
  buffer: Buffer,
  declaredMime: string
): Promise<ProcessedImageResult> {
  if (buffer.length === 0) {
    throw new ImageUploadError("VALIDATION_ERROR", "Image file is empty.", 400);
  }
  if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new ImageUploadError(
      "PAYLOAD_TOO_LARGE",
      `Image exceeds maximum allowed size of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
      413
    );
  }

  detectAllowedImageType(buffer, declaredMime);

  const webpBuffer = await sharp(buffer, { failOn: "error" })
    .rotate()
    .resize({
      width: MAX_IMAGE_DIMENSION_PX,
      height: MAX_IMAGE_DIMENSION_PX,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const uploadsDir = getUploadsDir();
  await mkdir(uploadsDir, { recursive: true });

  const filename = `${randomUUID()}.webp`;
  const targetPath = path.join(uploadsDir, filename);
  await writeFile(targetPath, webpBuffer.data, { flag: "wx" });

  return {
    filename,
    publicPath: `/uploads/${filename}`,
    width: webpBuffer.info.width,
    height: webpBuffer.info.height,
    sizeBytes: webpBuffer.info.size,
  };
}
