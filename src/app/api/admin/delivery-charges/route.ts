import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { requireStoreAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { apiJson, handleRouteError } from "@/lib/api-error";
import { createDeliveryChargeSchema } from "@/lib/validators/catalog";
import { DeliveryCharge } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const rules = await DeliveryCharge.find().sort({ zone: 1 }).lean();
    return apiJson({ data: rules });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireStoreAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    const raw: unknown = await req.json();
    const parsed = createDeliveryChargeSchema.parse(raw);

    await connectToDatabase();
    const created = await DeliveryCharge.create({
      zone: parsed.zone,
      state: parsed.state ?? null,
      pincodePrefix: parsed.pincodePrefix ?? null,
      feePaise: parsed.feePaise,
      freeAbovePaise: parsed.freeAbovePaise ?? null,
      isActive: parsed.isActive ?? true,
      updatedBy: guard.session.email,
    });

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "delivery_charge.create",
      entityType: "delivery_charge",
      entityId: created._id.toString(),
      requestId,
      summary: `Created delivery charge rule for zone ${created.zone}`,
      after: { zone: created.zone, feePaise: created.feePaise, isActive: created.isActive },
    });
    return apiJson({ data: created }, 201);
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
