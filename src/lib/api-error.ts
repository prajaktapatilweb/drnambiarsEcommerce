import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { ZodError } from "zod";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_ID"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "BUSINESS_RULE_ERROR"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "PAYLOAD_TOO_LARGE"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL_ERROR";

export function createRequestId(req?: Request): string {
  const incoming = req?.headers.get("x-request-id");
  if (incoming && incoming.length > 0 && incoming.length <= 128) {
    return incoming;
  }
  return randomUUID();
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  requestId?: string
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        requestId: requestId ?? randomUUID(),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export function apiJson<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;
}

export function handleRouteError(error: unknown, requestId: string): NextResponse {
  if (error instanceof ZodError) {
    const first = error.issues[0];
    const message = first
      ? `${first.path.join(".") || "payload"}: ${first.message}`
      : "Invalid request payload.";
    return apiError("VALIDATION_ERROR", message, 400, requestId);
  }

  if (typeof error === "object" && error !== null) {
    const maybeMongo = error as { code?: unknown; keyPattern?: Record<string, unknown> };
    if (maybeMongo.code === 11000) {
      const fields = maybeMongo.keyPattern ? Object.keys(maybeMongo.keyPattern).join(", ") : "field";
      return apiError("CONFLICT", `Duplicate value for unique ${fields}.`, 409, requestId);
    }
  }

  return apiError("INTERNAL_ERROR", "An unexpected server error occurred.", 500, requestId);
}
