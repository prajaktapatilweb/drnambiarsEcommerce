import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { requireAuth, requireOwnership } from "@/lib/rbac";
import { addressUpdateSchema } from "@/lib/validators/cart";
import { Address } from "@/models";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return apiError("INVALID_ID", "Invalid address ID.", 400, auth.requestId);
    }

    await connectToDatabase();
    const address = await Address.findById(id).lean();
    if (!address) {
      return apiError("NOT_FOUND", "Address not found.", 404, auth.requestId);
    }

    const ownerCheck = await requireOwnership(undefined, address.userId.toString());
    if (!ownerCheck.ok) return ownerCheck.response;

    return apiJson({
      address: {
        id: address._id.toString(),
        recipient: address.recipient,
        phone: address.phone,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        landmark: address.landmark,
        pincode: address.pincode,
        city: address.city,
        state: address.state,
        country: address.country,
        label: address.label,
        isDefault: address.isDefault,
      },
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return apiError("INVALID_ID", "Invalid address ID.", 400, auth.requestId);
    }

    const rawBody: unknown = await req.json();
    const parsed = addressUpdateSchema.parse(rawBody);

    await connectToDatabase();
    const existing = await Address.findById(id);
    if (!existing) {
      return apiError("NOT_FOUND", "Address not found.", 404, auth.requestId);
    }

    const ownerCheck = await requireOwnership(undefined, existing.userId.toString());
    if (!ownerCheck.ok) return ownerCheck.response;

    if (parsed.isDefault === true) {
      await Address.updateMany(
        { userId: existing.userId, isDefault: true, _id: { $ne: existing._id } },
        { $set: { isDefault: false } }
      );
    }

    if (parsed.recipient !== undefined) existing.recipient = parsed.recipient;
    if (parsed.phone !== undefined) existing.phone = parsed.phone;
    if (parsed.addressLine1 !== undefined) existing.addressLine1 = parsed.addressLine1;
    if (parsed.addressLine2 !== undefined) existing.addressLine2 = parsed.addressLine2;
    if (parsed.landmark !== undefined) existing.landmark = parsed.landmark;
    if (parsed.pincode !== undefined) existing.pincode = parsed.pincode;
    if (parsed.city !== undefined) existing.city = parsed.city;
    if (parsed.state !== undefined) existing.state = parsed.state;
    if (parsed.country !== undefined) existing.country = parsed.country;
    if (parsed.label !== undefined) existing.label = parsed.label;
    if (parsed.isDefault !== undefined) existing.isDefault = parsed.isDefault;

    await existing.save();

    return apiJson({
      address: {
        id: existing._id.toString(),
        recipient: existing.recipient,
        phone: existing.phone,
        addressLine1: existing.addressLine1,
        addressLine2: existing.addressLine2,
        landmark: existing.landmark,
        pincode: existing.pincode,
        city: existing.city,
        state: existing.state,
        country: existing.country,
        label: existing.label,
        isDefault: existing.isDefault,
      },
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const requestId = auth.requestId || createRequestId(req);

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return apiError("INVALID_ID", "Invalid address ID.", 400, requestId);
    }

    await connectToDatabase();
    const existing = await Address.findById(id).lean();
    if (!existing) {
      return apiError("NOT_FOUND", "Address not found.", 404, requestId);
    }

    const ownerCheck = await requireOwnership(undefined, existing.userId.toString());
    if (!ownerCheck.ok) return ownerCheck.response;

    await Address.deleteOne({ _id: existing._id });

    // If the deleted address was default, promote the most recent remaining address.
    if (existing.isDefault) {
      const nextDefault = await Address.findOne({ userId: existing.userId }).sort({
        createdAt: -1,
      });
      if (nextDefault) {
        nextDefault.isDefault = true;
        await nextDefault.save();
      }
    }

    return apiJson({ deleted: true, id });
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
