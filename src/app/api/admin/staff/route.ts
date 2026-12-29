import type { NextRequest } from "next/server";
import mongoose from "mongoose";
import { requireSuperAdmin } from "@/lib/admin-guard";
import { apiError, apiJson, handleRouteError } from "@/lib/api-error";
import { recordAuditLog } from "@/lib/audit";
import { connectToDatabase } from "@/lib/db";
import { getServerAuthEnv } from "@/lib/env";
import { revokeAllUserSessions } from "@/lib/session";
import { assignStaffRoleSchema } from "@/lib/validators/staff";
import { User } from "@/models";

export async function GET(req: NextRequest) {
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    await connectToDatabase();
    const staff = await User.find({
      role: mongoose.trusted({ $ne: "customer" }),
    })
      .select("_id email name role provider emailVerified isActive lastLoginAt createdAt")
      .sort({ role: 1, email: 1 })
      .lean();

    return apiJson({ data: staff });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;
  const { requestId } = guard;

  try {
    const raw: unknown = await req.json();
    const parsed = assignStaffRoleSchema.parse(raw);

    const env = getServerAuthEnv();
    if (parsed.email === env.SUPER_ADMIN_EMAIL) {
      return apiError(
        "FORBIDDEN",
        "The owner Super Admin role is controlled by environment configuration and cannot be modified here.",
        403,
        requestId
      );
    }

    await connectToDatabase();
    const user = await User.findOne({ email: parsed.email });

    if (!user) {
      return apiError(
        "NOT_FOUND",
        "No user account found with that email. The user must sign in once with Google and verify their email first.",
        404,
        requestId
      );
    }

    if (!user.emailVerified) {
      return apiError(
        "FORBIDDEN",
        "Staff roles can only be assigned to verified email addresses.",
        403,
        requestId
      );
    }

    if (user.role === "super_admin") {
      return apiError(
        "FORBIDDEN",
        "Cannot reassign a Super Admin account.",
        403,
        requestId
      );
    }

    const previousRole = user.role;
    user.role = parsed.role;
    await user.save();

    // Immediately revoke all existing sessions so the user must re-authenticate with Google + staff TTL.
    const revokedSessions = await revokeAllUserSessions(
      user._id.toString(),
      "role_assigned"
    );

    await recordAuditLog({
      actorUserId: guard.session.userId,
      actorRole: guard.session.role,
      action: "staff.role_assign",
      entityType: "user",
      entityId: user._id.toString(),
      requestId,
      summary: `Assigned role ${parsed.role} (revoked ${revokedSessions} session(s))`,
      before: { role: previousRole },
      after: { role: user.role, revokedSessions },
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
