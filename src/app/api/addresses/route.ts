import { NextRequest } from "next/server";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { requireAuth } from "@/lib/rbac";
import { addressCreateSchema } from "@/lib/validators/cart";
import { Address } from "@/models";

const MAX_SAVED_ADDRESSES = 10;

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    await connectToDatabase();
    const addresses = await Address.find({ userId: auth.session.userId })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();

    return apiJson({
      addresses: addresses.map((a) => ({
        id: a._id.toString(),
        recipient: a.recipient,
        phone: a.phone,
        addressLine1: a.addressLine1,
        addressLine2: a.addressLine2,
        landmark: a.landmark,
        pincode: a.pincode,
        city: a.city,
        state: a.state,
        country: a.country,
        label: a.label,
        isDefault: a.isDefault,
      })),
    });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    const parsed = addressCreateSchema.parse(rawBody);

    await connectToDatabase();

    const existingCount = await Address.countDocuments({
      userId: auth.session.userId,
    });
    if (existingCount >= MAX_SAVED_ADDRESSES) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        `You can save up to ${MAX_SAVED_ADDRESSES} addresses. Please remove an older address first.`,
        422,
        auth.requestId
      );
    }

    const shouldBeDefault = parsed.isDefault || existingCount === 0;
    if (shouldBeDefault) {
      await Address.updateMany(
        { userId: auth.session.userId, isDefault: true },
        { $set: { isDefault: false } }
      );
    }

    const created = await Address.create({
      userId: auth.session.userId,
      recipient: parsed.recipient,
      phone: parsed.phone,
      addressLine1: parsed.addressLine1,
      addressLine2: parsed.addressLine2,
      landmark: parsed.landmark,
      pincode: parsed.pincode,
      city: parsed.city,
      state: parsed.state,
      country: parsed.country,
      label: parsed.label,
      isDefault: shouldBeDefault,
    });

    return apiJson(
      {
        address: {
          id: created._id.toString(),
          recipient: created.recipient,
          phone: created.phone,
          addressLine1: created.addressLine1,
          addressLine2: created.addressLine2,
          landmark: created.landmark,
          pincode: created.pincode,
          city: created.city,
          state: created.state,
          country: created.country,
          label: created.label,
          isDefault: created.isDefault,
        },
      },
      201
    );
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}
