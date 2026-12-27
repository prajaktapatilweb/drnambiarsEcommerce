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
import { updateDeliveryChargeSchema } from "@/lib/validators/catalog";
import { DeliveryCharge } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid delivery charge ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateDeliveryChargeSchema.parse(raw);

    await connectToDatabase();
    const updated = await DeliveryCharge.findByIdAndUpdate(
      id,
      { $set: { ...parsed, updatedBy: guard.actor } },
      { new: true }
    ).lean();
    if (!updated) {
      return apiError("NOT_FOUND", "Delivery charge rule not found.", 404, requestId);
    }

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
    return apiError("INVALID_ID", "Invalid delivery charge ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const deleted = await DeliveryCharge.findByIdAndDelete(id).lean();
    if (!deleted) {
      return apiError("NOT_FOUND", "Delivery charge rule not found.", 404, requestId);
    }
    return apiJson({ deleted: true, id });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
