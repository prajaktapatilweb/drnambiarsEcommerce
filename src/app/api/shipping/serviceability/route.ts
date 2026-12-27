import { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  createRequestId,
  handleRouteError,
} from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  CourierApiError,
  CourierNotConfiguredError,
  getCourierProvider,
} from "@/lib/shipping";
import { serviceabilityQuerySchema } from "@/lib/validators/shipping";

export async function GET(req: NextRequest) {
  const requestId = createRequestId(req);

  const rateLimitRes = await enforceRateLimit(req, "search", requestId);
  if (rateLimitRes) return rateLimitRes;

  try {
    const searchParams = req.nextUrl.searchParams;
    const rawQuery: Record<string, string> = {};
    const pincode = searchParams.get("pincode");
    const weightGrams = searchParams.get("weightGrams");
    if (pincode !== null) rawQuery.pincode = pincode;
    if (weightGrams !== null) rawQuery.weightGrams = weightGrams;

    const parsed = serviceabilityQuerySchema.parse(rawQuery);
    const courier = getCourierProvider();

    const result = await courier.checkServiceability({
      deliveryPincode: parsed.pincode,
      weightGrams: parsed.weightGrams,
      cod: false, // Prepaid only
    });

    return apiJson(result, 200);
  } catch (error: unknown) {
    if (error instanceof CourierNotConfiguredError) {
      return apiError(
        "BUSINESS_RULE_ERROR",
        "Shipping serviceability check is currently unavailable.",
        503,
        requestId
      );
    }
    if (error instanceof CourierApiError) {
      return apiError(
        "INTERNAL_ERROR",
        "Unable to verify pincode serviceability right now. Please try again shortly.",
        502,
        requestId
      );
    }
    return handleRouteError(error, requestId);
  }
}
