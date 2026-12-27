import { createHash, randomUUID } from "node:crypto";
import { connectToDatabase } from "./db";
import { logger } from "./logger";
import { executeResilientCall } from "./resilience";
import { EmailLog } from "@/models";

export type EmailType =
  | "complaint_customer_copy"
  | "complaint_grievance_alert"
  | "order_confirmation"
  | "payment_failed"
  | "order_shipped"
  | "order_delivered"
  | "order_cancelled"
  | "return_received"
  | "refund_processed"
  | "admin_new_order_alert"
  | "admin_low_stock_alert";

export interface EmailAttachment {
  filename: string;
  contentBase64: string;
  contentType: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  emailType: EmailType;
  referenceId?: string;
  orderId?: string;
  attachments?: EmailAttachment[];
}

export interface EmailSendResult {
  messageId: string;
  status: "queued" | "sent" | "failed" | "deferred";
  provider: string;
  timestamp: string;
  emailType: EmailType;
  errorCode?: string;
}

export class EmailRateLimitError extends Error {
  readonly status = 429;
  readonly provider: string;

  constructor(provider: string, message = "Email provider daily/rate limit reached") {
    super(message);
    this.name = "EmailRateLimitError";
    this.provider = provider;
  }
}

export interface EmailService {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

function hashRecipient(email: string): string {
  return createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
}

function maskRecipient(email: string): string {
  const normalized = email.trim().toLowerCase();
  const [local, domain] = normalized.split("@");
  if (!local || !domain) return "***";
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

async function persistEmailMetadataLog(
  message: EmailMessage,
  result: EmailSendResult,
  attemptCount = 1
): Promise<void> {
  try {
    await connectToDatabase();
    await EmailLog.updateOne(
      { messageId: result.messageId },
      {
        $setOnInsert: {
          messageId: result.messageId,
          emailType: message.emailType,
          recipientHash: hashRecipient(message.to),
          recipientMasked: maskRecipient(message.to),
          referenceId: message.referenceId ?? null,
          orderId: message.orderId ?? null,
          status: result.status,
          provider: result.provider,
          attemptCount,
          errorCode: result.errorCode ?? null,
        },
      },
      { upsert: true }
    );
  } catch {
    // Non-fatal metadata persistence guard
  }

  logger.info(
    {
      event: "email_dispatch",
      messageId: result.messageId,
      emailType: message.emailType,
      provider: result.provider,
      status: result.status,
      referenceId: message.referenceId ?? null,
    },
    "Email dispatch metadata recorded"
  );
}

/**
 * Resend API adapter wrapped with opossum circuit breaker and AbortController timeout.
 * Throws EmailRateLimitError on HTTP 429 so BullMQ retries/defers without dropping emails.
 */
class ResendEmailService implements EmailService {
  private readonly apiKey: string;
  private readonly fromAddress: string;

  constructor(apiKey: string, fromAddress: string) {
    this.apiKey = apiKey;
    this.fromAddress = fromAddress;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const payload: Record<string, unknown> = {
      from: this.fromAddress,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    };

    if (message.attachments && message.attachments.length > 0) {
      payload.attachments = message.attachments.map((att) => ({
        filename: att.filename,
        content: att.contentBase64,
      }));
    }

    const response = await executeResilientCall(
      {
        name: "resend-email-api",
        timeoutMs: 10_000,
        errorThresholdPercentage: 50,
        resetTimeoutMs: 60_000,
        volumeThreshold: 5,
      },
      async (signal) => {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal,
          cache: "no-store",
        });

        if (res.status === 429) {
          throw new EmailRateLimitError("resend");
        }

        const json = (await res.json().catch(() => null)) as
          | { id?: string; name?: string }
          | null;

        if (!res.ok) {
          throw new Error(`Resend HTTP ${res.status}${json?.name ? `: ${json.name}` : ""}`);
        }
        return json;
      }
    );

    const result: EmailSendResult = {
      messageId: response?.id ?? `resend-${randomUUID()}`,
      status: "sent",
      provider: "resend",
      timestamp: new Date().toISOString(),
      emailType: message.emailType,
    };
    await persistEmailMetadataLog(message, result);
    return result;
  }
}

/**
 * Gmail API fallback adapter using OAuth bearer token (when GMAIL_API_ACCESS_TOKEN is provided).
 */
class GmailApiEmailService implements EmailService {
  private readonly accessToken: string;
  private readonly fromAddress: string;

  constructor(accessToken: string, fromAddress: string) {
    this.accessToken = accessToken;
    this.fromAddress = fromAddress;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const rawMime = [
      `From: ${this.fromAddress}`,
      `To: ${message.to}`,
      `Subject: ${message.subject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "",
      message.text,
    ].join("\r\n");

    const encoded = Buffer.from(rawMime, "utf8").toString("base64url");

    const response = await executeResilientCall(
      {
        name: "gmail-email-api",
        timeoutMs: 10_000,
        errorThresholdPercentage: 50,
        resetTimeoutMs: 60_000,
        volumeThreshold: 5,
      },
      async (signal) => {
        const res = await fetch(
          "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ raw: encoded }),
            signal,
            cache: "no-store",
          }
        );

        if (res.status === 429) {
          throw new EmailRateLimitError("gmail");
        }

        const json = (await res.json().catch(() => null)) as { id?: string } | null;
        if (!res.ok) {
          throw new Error(`Gmail API HTTP ${res.status}`);
        }
        return json;
      }
    );

    const result: EmailSendResult = {
      messageId: response?.id ?? `gmail-${randomUUID()}`,
      status: "sent",
      provider: "gmail",
      timestamp: new Date().toISOString(),
      emailType: message.emailType,
    };
    await persistEmailMetadataLog(message, result);
    return result;
  }
}

/**
 * Safe deferred adapter used when neither RESEND_API_KEY nor GMAIL_API_ACCESS_TOKEN is set.
 * Persists metadata only (>= 1 year) without logging email bodies or failing checkout flows.
 */
class DeferredEmailService implements EmailService {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    const result: EmailSendResult = {
      messageId: `deferred-${randomUUID()}`,
      status: "deferred",
      provider: "deferred-unconfigured",
      timestamp: new Date().toISOString(),
      emailType: message.emailType,
    };
    await persistEmailMetadataLog(message, result);
    return result;
  }
}

let activeEmailService: EmailService | null = null;

function resolveDefaultEmailService(): EmailService {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromAddress =
    process.env.EMAIL_FROM?.trim() || "orders@drnambiars.com";
  if (resendKey) {
    return new ResendEmailService(resendKey, fromAddress);
  }

  const gmailToken = process.env.GMAIL_API_ACCESS_TOKEN?.trim();
  if (gmailToken) {
    return new GmailApiEmailService(gmailToken, fromAddress);
  }

  return new DeferredEmailService();
}

export function getEmailService(): EmailService {
  if (!activeEmailService) {
    activeEmailService = resolveDefaultEmailService();
  }
  return activeEmailService;
}

export function setEmailService(service: EmailService): void {
  activeEmailService = service;
}
