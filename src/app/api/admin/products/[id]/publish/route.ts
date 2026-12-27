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
import { publishProductSchema } from "@/lib/validators/catalog";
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
    const raw: unknown = await req.json();
    const parsed = publishProductSchema.parse(raw);

    await connectToDatabase();
    const product = await Product.findById(id);
    if (!product) {
      return apiError("NOT_FOUND", "Product not found.", 404, requestId);
    }

    if (parsed.action === "publish") {
      if (product.status !== "approved" || !product.approvedBy) {
        return apiError(
          "BUSINESS_RULE_ERROR",
          "Product must be approved by a named approver before publishing.",
          422,
          requestId
        );
      }
      product.status = "published";
    } else {
      product.status = "draft";
    }

    await product.save();
    await invalidateProductCache([product.slug]);
    return apiJson({ data: product });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
