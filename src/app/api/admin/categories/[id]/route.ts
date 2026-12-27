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
import { invalidateCategoryCache } from "@/lib/cache";
import { updateCategorySchema } from "@/lib/validators/catalog";
import { Category } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid category ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const category = await Category.findById(id).lean();
    if (!category) {
      return apiError("NOT_FOUND", "Category not found.", 404, requestId);
    }
    return apiJson({ data: category });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid category ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateCategorySchema.parse(raw);

    await connectToDatabase();
    const updated = await Category.findByIdAndUpdate(id, { $set: parsed }, { new: true }).lean();
    if (!updated) {
      return apiError("NOT_FOUND", "Category not found.", 404, requestId);
    }

    await invalidateCategoryCache();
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
    return apiError("INVALID_ID", "Invalid category ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await Category.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Category not found.", 404, requestId);
    }

    await invalidateCategoryCache();
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
