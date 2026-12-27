import type { NextRequest } from "next/server";
import { requireSuperAdmin } from "@/lib/admin-guard";
import {
  apiError,
  apiJson,
  handleRouteError,
  isValidObjectId,
} from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { getServerAuthEnv } from "@/lib/env";
import { revokeAllUserSessions } from "@/lib/session";
import { updateStaffRoleSchema } from "@/lib/validators/staff";
import { User } from "@/models";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid user ID.", 400, requestId);
  }

  try {
    const raw: unknown = await req.json();
    const parsed = updateStaffRoleSchema.parse(raw);

    await connectToDatabase();
    const user = await User.findById(id);
    if (!user) {
      return apiError("NOT_FOUND", "User not found.", 404, requestId);
    }

    const env = getServerAuthEnv();
    if (user.email === env.SUPER_ADMIN_EMAIL || user.role === "super_admin") {
      return apiError(
        "FORBIDDEN",
        "The Super Admin account cannot be modified or deactivated here.",
        403,
        requestId
      );
    }

    if (!user.emailVerified && parsed.role) {
      return apiError(
        "FORBIDDEN",
        "Staff roles can only be assigned to verified email addresses.",
        403,
        requestId
      );
    }

    const before = { role: user.role, isActive: user.isActive };

    if (parsed.role !== undefined) {
      user.role = parsed.role;
    }
    if (parsed.isActive !== undefined) {
      user.isActive = parsed.isActive;
    }
    await user.save();

    const reason =
      parsed.isActive === false ? "account_deactivated" : "role_changed";
    const revokedSessions = await revokeAllUserSessions(id, reason);

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "staff.role_update",
      entityType: "user",
      entityId: id,
      requestId,
      summary: `Updated staff account (revoked ${revokedSessions} session(s))`,
      before,
      after: { role: user.role, isActive: user.isActive, revokedSessions },
    });

    return apiJson({
      data: {
        _id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        provider: user.provider,
        emailVerified: user.emailVerified,
        isActive: user.isActive,
      },
      revokedSessions,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;
  const { id } = await params;

  if (!isValidObjectId(id)) {
    return apiError("INVALID_ID", "Invalid user ID.", 400, requestId);
  }

  try {
    await connectToDatabase();
    const user = await User.findById(id);
    if (!user) {
      return apiError("NOT_FOUND", "User not found.", 404, requestId);
    }

    const env = getServerAuthEnv();
    if (user.email === env.SUPER_ADMIN_EMAIL || user.role === "super_admin") {
      return apiError(
        "FORBIDDEN",
        "The Super Admin account cannot be removed here.",
        403,
        requestId
      );
    }

    const previousRole = user.role;
    user.role = "customer";
    await user.save();

    const revokedSessions = await revokeAllUserSessions(id, "staff_removed");

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "staff.role_remove",
      entityType: "user",
      entityId: id,
      requestId,
      summary: `Removed staff role (revoked ${revokedSessions} session(s))`,
      before: { role: previousRole },
      after: { role: "customer", revokedSessions },
    });

    return apiJson({
      deleted: true,
      id,
      revokedSessions,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
