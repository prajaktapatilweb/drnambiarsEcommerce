import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireAdminDevStub } from "@/lib/admin-guard";
import { apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { invalidateCategoryCache } from "@/lib/cache";
import { createCategorySchema } from "@/lib/validators/catalog";
import { Category } from "@/models";

export async function GET(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

  try {
    await connectToDatabase();
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 }).lean();
    return apiJson({ data: categories });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = requireAdminDevStub(req);
  if (!guard.ok) return guard.response;
  const requestId = createRequestId(req);

  try {
    const raw: unknown = await req.json();
    const parsed = createCategorySchema.parse(raw);

    await connectToDatabase();
    const created = await Category.create({
      slug: parsed.slug,
      name: parsed.name,
      description: parsed.description ?? "",
      sortOrder: parsed.sortOrder ?? 0,
      isActive: parsed.isActive ?? true,
    });

    await invalidateCategoryCache();
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
