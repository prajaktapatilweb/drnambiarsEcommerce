import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { calculateCartPricingFromDb } from "@/lib/pricing-server";
import { requireAuth } from "@/lib/rbac";
import { checkoutPreviewQuerySchema } from "@/lib/validators/cart";
import { Address, Cart } from "@/models";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawParams: Record<string, string> = {};
    const addressId = req.nextUrl.searchParams.get("addressId");
    const state = req.nextUrl.searchParams.get("state");
    const pincode = req.nextUrl.searchParams.get("pincode");
    if (addressId) rawParams.addressId = addressId;
    if (state) rawParams.state = state;
    if (pincode) rawParams.pincode = pincode;

    const query = checkoutPreviewQuerySchema.parse(rawParams);

    await connectToDatabase();

    let buyerState: string | null = query.state ?? null;
    let buyerPincode: string | null = query.pincode ?? null;

    if (query.addressId) {
      if (!isValidObjectId(query.addressId)) {
        return apiError("INVALID_ID", "Invalid address ID.", 400, auth.requestId);
      }
      const address = await Address.findById(query.addressId).lean();
      if (!address) {
        return apiError("NOT_FOUND", "Address not found.", 404, auth.requestId);
      }
      if (address.userId.toString() !== auth.session.userId) {
        return apiError(
          "FORBIDDEN",
          "You do not have permission to use this address.",
          403,
          auth.requestId
        );
      }
      buyerState = address.state;
      buyerPincode = address.pincode;
    } else if (!buyerState) {
      const defaultAddr = await Address.findOne({
        userId: auth.session.userId,
        isDefault: true,
      }).lean();
      if (defaultAddr) {
        buyerState = defaultAddr.state;
        buyerPincode = defaultAddr.pincode;
      }
    }

    const cart = await Cart.findOne({ userId: auth.session.userId }).lean();
    const pricing = await calculateCartPricingFromDb({
      items: cart?.items ?? [],
      couponCode: cart?.couponCode ?? null,
      userId: auth.session.userId,
      buyerState,
      buyerPincode,
    });

    return apiJson({ pricing });
  } catch (error: unknown) {
    return handleRouteError(error, auth.requestId);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  const requestId = auth.requestId || createRequestId(req);

  try {
    await connectToDatabase();
    await Cart.updateOne(
      { userId: auth.session.userId },
      { $set: { items: [], couponCode: null } },
      { upsert: true }
    );

    const pricing = await calculateCartPricingFromDb({
      items: [],
      couponCode: null,
      userId: auth.session.userId,
    });

    return apiJson({ pricing, cleared: true });
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
