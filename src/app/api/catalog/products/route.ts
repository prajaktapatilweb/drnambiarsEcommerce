import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createRequestId } from "@/lib/api-error";
import { getPublicCatalogProducts } from "@/lib/catalog";
import { enforceRateLimit } from "@/lib/rate-limit";

const querySchema = z
  .object({
    category: z.string().trim().max(100).optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(24).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const requestId = createRequestId(req);
  const rateLimitRes = await enforceRateLimit(req, "search", requestId);
  if (rateLimitRes) return rateLimitRes;

  const parsed = querySchema.safeParse({
    category: req.nextUrl.searchParams.get("category") ?? undefined,
    q: req.nextUrl.searchParams.get("q") ?? undefined,
    page: req.nextUrl.searchParams.get("page") ?? undefined,
    limit: req.nextUrl.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid query parameters." } },
      { status: 400 }
    );
  }

  const result = await getPublicCatalogProducts({
    categorySlug: parsed.data.category,
    q: parsed.data.q,
    page: parsed.data.page,
    limit: parsed.data.limit,
  });

  if (result.error) {
    return NextResponse.json(
      { error: { code: "SERVICE_UNAVAILABLE", message: result.error } },
      { status: 503 }
    );
  }

  return NextResponse.json(result, {
    headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" },
  });
}
