import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireStoreAdmin } from "@/lib/admin-guard";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { AuditLog } from "@/models";

const querySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).optional(),
    entityType: z.string().trim().max(60).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  const parsed = querySchema.safeParse({
    limit: req.nextUrl.searchParams.get("limit") ?? undefined,
    entityType: req.nextUrl.searchParams.get("entityType") ?? undefined,
  });

  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid query parameters.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const filter: { entityType?: string } = {};
    if (parsed.data.entityType) {
      filter.entityType = parsed.data.entityType;
    }

    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(parsed.data.limit ?? 50)
      .lean();

    return apiJson({ data: logs });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
