import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { invalidateProductCache } from "@/lib/cache";
import {
  ImageUploadError,
  processAndSaveProductImage,
} from "@/lib/image-upload";
import { Product } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid product ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const product = await Product.findById(id);
    if (!product) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const altRaw = formData.get("alt");
    const alt = typeof altRaw === "string" && altRaw.trim().length > 0
      ? altRaw.trim().slice(0, 160)
      : product.name;

    if (!(file instanceof File)) {
      return apiError("VALIDATION_ERROR", "Missing image file field 'file'.", 400, requestId);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const saved = await processAndSaveProductImage(buffer, file.type);

    product.images.push({
      path: saved.publicPath,
      alt,
      sortOrder: product.images.length,
    });
    await product.save();

    await invalidateProductCache([product.slug]);
    return apiJson({ data: saved }, 201);
  } catch (error) {
    if (error instanceof ImageUploadError) {
      return apiError(error.code, error.message, error.status, requestId);
    }
    return handleRouteError(error, requestId);
  }
}
