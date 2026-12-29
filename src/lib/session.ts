import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import mongoose from "mongoose";
import { connectToDatabase } from "./db";
import { getServerAuthEnv } from "./env";
import {
  Session,
  User,
  isStaffRole,
  type AuthProvider,
  type UserRole,
} from "@/models";

export const SESSION_COOKIE_NAME = "dn_session";

function getJwtSecretBytes(): Uint8Array {
  const { JWT_SECRET } = getServerAuthEnv();
  return new TextEncoder().encode(JWT_SECRET);
}

/**
 * One-way HMAC-SHA256 hash so raw client IP addresses are never stored in session records.
 */
export function hashIpAddress(ip: string): string {
  const { JWT_SECRET } = getServerAuthEnv();
  return createHmac("sha256", JWT_SECRET)
    .update(`ip:${ip.trim().toLowerCase()}`)
    .digest("hex");
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first && first.length <= 128) {
      return first;
    }
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 128) {
    return realIp;
  }
  return "unknown";
}

export function extractUserAgent(req: Request): string {
  const ua = req.headers.get("user-agent")?.trim();
  if (!ua) {
    return "unknown";
  }
  return ua.slice(0, 512);
}

export interface SessionJwtPayload {
  sessionId: string;
  userId: string;
}

export async function signSessionJwt(params: {
  sessionId: string;
  userId: string;
  ttlSeconds: number;
}): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(params.userId)
    .setJti(params.sessionId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + params.ttlSeconds)
    .sign(getJwtSecretBytes());
}

export async function verifySessionJwt(
  token: string
): Promise<SessionJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ["HS256"],
    });
    const sessionId = typeof payload.jti === "string" ? payload.jti : "";
    const userId = typeof payload.sub === "string" ? payload.sub : "";
    if (!sessionId || !userId) {
      return null;
    }
    return { sessionId, userId };
  } catch {
    return null;
  }
}

export function getSessionTtlSeconds(role: UserRole): number {
  const env = getServerAuthEnv();
  return isStaffRole(role)
    ? env.SESSION_STAFF_TTL_SECONDS
    : env.SESSION_CUSTOMER_TTL_SECONDS;
}

export interface SessionCookieConfig {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: "/";
    maxAge: number;
    expires: Date;
  };
}

export function getClearSessionCookieConfig(): SessionCookieConfig {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    },
  };
}

export async function createServerSession(params: {
  userId: string;
  role: UserRole;
  provider: AuthProvider;
  ipAddress: string;
  userAgent: string;
}): Promise<{
  sessionId: string;
  expiresAt: Date;
  cookie: SessionCookieConfig;
}> {
  const env = getServerAuthEnv();
  const sessionId = randomUUID();
  const ttlSeconds = getSessionTtlSeconds(params.role);
  const now = Date.now();
  const expiresAt = new Date(now + ttlSeconds * 1000);

  await connectToDatabase();
  await Session.create({
    sessionId,
    userId: params.userId,
    role: params.role,
    provider: params.provider,
    expiresAt,
    revokedAt: null,
    revokedReason: null,
    ipHash: hashIpAddress(params.ipAddress),
    userAgent: params.userAgent.slice(0, 512) || "unknown",
  });

  const token = await signSessionJwt({
    sessionId,
    userId: params.userId,
    ttlSeconds,
  });

  return {
    sessionId,
    expiresAt,
    cookie: {
      name: SESSION_COOKIE_NAME,
      value: token,
      options: {
        httpOnly: true,
        secure: env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ttlSeconds,
        expires: expiresAt,
      },
    },
  };
}

export interface ActiveSession {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  provider: AuthProvider;
  emailVerified: boolean;
  expiresAt: Date;
}

/**
 * Verifies the HS256 JWT cookie and confirms the backing MongoDB session is active,
 * unrevoked, and unexpired, returning the authoritative role from the User record.
 */
export async function getCurrentSession(): Promise<ActiveSession | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }

  const verified = await verifySessionJwt(rawToken);
  if (!verified) {
    return null;
  }

  await connectToDatabase();

  const now = new Date();
  const session = await Session.findOne({
    sessionId: verified.sessionId,
    userId: verified.userId,
    revokedAt: null,
    expiresAt: mongoose.trusted({ $gt: now }),
  }).lean();

  if (!session) {
    return null;
  }

  const user = await User.findById(session.userId).lean();
  if (!user || !user.isActive || !user.emailVerified) {
    return null;
  }

  return {
    sessionId: session.sessionId,
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    provider: session.provider,
    emailVerified: user.emailVerified,
    expiresAt: session.expiresAt,
  };
}

export async function revokeSessionById(
  sessionId: string,
  reason: string
): Promise<boolean> {
  await connectToDatabase();
  const result = await Session.updateOne(
    { sessionId, revokedAt: null },
    {
      $set: {
        revokedAt: new Date(),
        revokedReason: reason.slice(0, 120),
      },
    }
  );
  return result.modifiedCount > 0;
}

export async function revokeAllUserSessions(
  userId: string,
  reason: string
): Promise<number> {
  await connectToDatabase();
  const result = await Session.updateMany(
    { userId, revokedAt: null },
    {
      $set: {
        revokedAt: new Date(),
        revokedReason: reason.slice(0, 120),
      },
    }
  );
  return result.modifiedCount;
}
