import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireCatalogEditor } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { invalidateCategoryCache } from "@/lib/cache";
import { createCategorySchema } from "@/lib/validators/catalog";
import { Category } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 }).lean();
    return apiJson({ data: categories });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireCatalogEditor(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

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
    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "category.create",
      entityType: "category",
      entityId: created._id.toString(),
      requestId,
      summary: `Created category ${created.slug}`,
      after: { slug: created.slug, name: created.name, isActive: created.isActive },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
