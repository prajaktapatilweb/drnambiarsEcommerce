import { randomUUID } from "node:crypto";

export type EmailType =
  | "complaint_customer_copy"
  | "complaint_grievance_alert"
  | "order_confirmation"
  | "order_shipped"
  | "refund_processed";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  emailType: EmailType;
  referenceId?: string;
}

export interface EmailSendResult {
  messageId: string;
  status: "queued" | "sent" | "failed" | "deferred";
  provider: string;
  timestamp: string;
  emailType: EmailType;
}

/**
 * Provider-swappable transactional email interface.
 * Wired to Resend + BullMQ (with >= 1y metadata logging, no email bodies) in Phase 4.
 */
export interface EmailService {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/**
 * Phase 3C placeholder adapter.
 * Records only non-PII metadata (messageId, emailType, status, timestamp) — never logs email bodies.
 */
class DeferredEmailService implements EmailService {
  async send(message: EmailMessage): Promise<EmailSendResult> {
    return {
      messageId: `deferred-${randomUUID()}`,
      status: "queued",
      provider: "pending-resend-phase4",
      timestamp: new Date().toISOString(),
      emailType: message.emailType,
    };
  }
}

let activeEmailService: EmailService = new DeferredEmailService();

export function getEmailService(): EmailService {
  return activeEmailService;
}

export function setEmailService(service: EmailService): void {
  activeEmailService = service;
}
