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
import { updateBatchSchema } from "@/lib/validators/catalog";
import { Batch, Product } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid batch ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateBatchSchema.parse(raw);

    await connectToDatabase();
    const existing = await Batch.findById(id).lean();
    if (!existing) {
      return apiError("NOT_FOUND", "Batch not found.", 404, requestId);
    }

    const nextMfg = parsed.mfgDate ? new Date(parsed.mfgDate) : existing.mfgDate;
    const nextExpiry = parsed.expiryDate ? new Date(parsed.expiryDate) : existing.expiryDate;
    if (nextExpiry.getTime() <= nextMfg.getTime()) {
      return apiError("VALIDATION_ERROR", "expiryDate must be after mfgDate.", 400, requestId);
    }

    const updatePayload: Record<string, unknown> = { ...parsed };
    if (parsed.mfgDate) updatePayload.mfgDate = nextMfg;
    if (parsed.expiryDate) updatePayload.expiryDate = nextExpiry;

    const updated = await Batch.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true }
    ).lean();

    if (!updated) {
      return apiError("NOT_FOUND", "Batch not found.", 404, requestId);
    }

    const product = await Product.findById(updated.productId).lean();
    await invalidateProductCache(product ? [product.slug] : []);
    return apiJson({ data: updated });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid batch ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await Batch.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Batch not found.", 404, requestId);
    }
    const product = await Product.findById(deleted.productId).lean();
    await invalidateProductCache(product ? [product.slug] : []);
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
