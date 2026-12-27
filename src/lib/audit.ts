import { connectToDatabase } from "./db";
import { AuditLog, type UserRole } from "@/models";

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "idtoken",
  "jwt",
  "secret",
  "cookie",
  "authorization",
  "privatekey",
  "emailbody",
  "html",
  "body",
  "phone",
]);

function redactObject(
  input: Record<string, unknown> | null | undefined,
  depth = 0
): Record<string, unknown> | null {
  if (!input || typeof input !== "object" || depth > 3) {
    return null;
  }

  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      output[key] = "[REDACTED]";
      continue;
    }
    if (value instanceof Date) {
      output[key] = value.toISOString();
    } else if (Array.isArray(value)) {
      output[key] = value.slice(0, 20).map((item) =>
        typeof item === "object" && item !== null && !(item instanceof Date)
          ? redactObject(item as Record<string, unknown>, depth + 1)
          : item
      );
    } else if (typeof value === "object" && value !== null) {
      output[key] = redactObject(value as Record<string, unknown>, depth + 1);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export interface RecordAuditLogInput {
  actorUserId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

/**
 * Persists an immutable audit log entry for privileged actions.
 * Sensitive keys (passwords, tokens, cookies, email bodies, phone) are automatically redacted.
 */
export async function recordAuditLog(input: RecordAuditLogInput): Promise<void> {
  await connectToDatabase();
  await AuditLog.create({
    actorUserId: input.actorUserId,
    actorRole: input.actorRole,
    action: input.action.slice(0, 100),
    entityType: input.entityType.slice(0, 60),
    entityId: input.entityId.slice(0, 100),
    requestId: input.requestId.slice(0, 128),
    summary: input.summary.slice(0, 500),
    beforeRedacted: redactObject(input.before ?? null),
    afterRedacted: redactObject(input.after ?? null),
  });
}
