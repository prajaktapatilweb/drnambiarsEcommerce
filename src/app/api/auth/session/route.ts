import { NextRequest } from "next/server";
import { apiError, apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { verifyCsrfOrigin } from "@/lib/csrf";
import { connectToDatabase } from "@/lib/db";
import { getServerAuthEnv } from "@/lib/env";
import {
  UnsupportedAuthProviderError,
  verifyFirebaseIdToken,
} from "@/lib/firebase-admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resolveRoleForEmail } from "@/lib/rbac";
import {
  createServerSession,
  extractClientIp,
  extractUserAgent,
} from "@/lib/session";
import {
  PRIVACY_NOTICE_VERSION,
  createSessionSchema,
} from "@/lib/validators/auth";
import { User, isStaffRole } from "@/models";

export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const rateLimitRes = await enforceRateLimit(req, "auth", requestId);
  if (rateLimitRes) return rateLimitRes;

  const csrfError = verifyCsrfOrigin(req, requestId);
  if (csrfError) return csrfError;

  try {
    const rawBody: unknown = await req.json();
    const parsed = createSessionSchema.parse(rawBody);

    // Start Firebase verification and MongoDB connection concurrently to cut cold-start latency.
    const [identityResult, dbResult] = await Promise.allSettled([
      verifyFirebaseIdToken(parsed.idToken),
      connectToDatabase(),
    ]);

    if (identityResult.status === "rejected") {
      const error: unknown = identityResult.reason;
      if (error instanceof UnsupportedAuthProviderError) {
        return apiError(
          "FORBIDDEN",
          "This sign-in method is not permitted. Use Google sign-in or email and password.",
          403,
          requestId
        );
      }
      return apiError(
        "UNAUTHORIZED",
        "Invalid or expired authentication token.",
        401,
        requestId
      );
    }

    const identity = identityResult.value;

    if (!identity.email || !identity.emailVerified) {
      return apiError(
        "FORBIDDEN",
        "Please verify your email address before signing in.",
        403,
        requestId
      );
    }

    if (dbResult.status === "rejected") {
      throw dbResult.reason;
    }

    const env = getServerAuthEnv();

    const existingUser = await User.findOne({
      $or: [{ firebaseUid: identity.uid }, { email: identity.email }],
    });

    if (existingUser && !existingUser.isActive) {
      return apiError(
        "FORBIDDEN",
        "This account has been deactivated. Contact support for assistance.",
        403,
        requestId
      );
    }

    const effectiveRole = resolveRoleForEmail({
      email: identity.email,
      ownerEmail: env.SUPER_ADMIN_EMAIL,
      existingRole: existingUser?.role ?? null,
    });

    // Owner and staff must use Google Sign-In only (with 2SV enabled on Google).
    if (isStaffRole(effectiveRole) && identity.provider !== "google") {
      return apiError(
        "FORBIDDEN",
        "Owner and staff accounts must sign in using Google Sign-In only.",
        403,
        requestId
      );
    }

    const now = new Date();
    let user = existingUser;

    if (!user) {
      user = await User.create({
        firebaseUid: identity.uid,
        email: identity.email,
        emailVerified: true,
        provider: identity.provider,
        role: effectiveRole,
        isActive: true,
        name: identity.name,
        isAdultConfirmed: Boolean(parsed.isAdultConfirmed),
        ageConfirmedAt: parsed.isAdultConfirmed ? now : null,
        privacyNoticeVersion: parsed.privacyNoticeAccepted
          ? (parsed.privacyNoticeVersion ?? PRIVACY_NOTICE_VERSION)
          : null,
        privacyNoticeAcceptedAt: parsed.privacyNoticeAccepted ? now : null,
        lastLoginAt: now,
      });
    } else {
      user.firebaseUid = identity.uid;
      user.email = identity.email;
      user.emailVerified = true;
      user.provider = identity.provider;
      user.role = effectiveRole;
      if (!user.name && identity.name) {
        user.name = identity.name;
      }
      if (parsed.isAdultConfirmed && !user.isAdultConfirmed) {
        user.isAdultConfirmed = true;
        user.ageConfirmedAt = now;
      }
      if (parsed.privacyNoticeAccepted && !user.privacyNoticeAcceptedAt) {
        user.privacyNoticeVersion =
          parsed.privacyNoticeVersion ?? PRIVACY_NOTICE_VERSION;
        user.privacyNoticeAcceptedAt = now;
      }
      user.lastLoginAt = now;
      await user.save();
    }

    const { expiresAt, cookie } = await createServerSession({
      userId: user._id.toString(),
      role: user.role,
      provider: identity.provider,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });

    const response = apiJson({
      user: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        provider: identity.provider,
        emailVerified: user.emailVerified,
      },
      expiresAt: expiresAt.toISOString(),
    });

    response.cookies.set(cookie.name, cookie.value, cookie.options);
    return response;
  } catch (error: unknown) {
    return handleRouteError(error, requestId);
  }
}
