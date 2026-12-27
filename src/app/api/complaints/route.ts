import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { apiJson, createRequestId, handleRouteError } from "@/lib/api-error";
import { verifyCsrfOrigin } from "@/lib/csrf";
import { connectToDatabase } from "@/lib/db";
import { getEmailService } from "@/lib/email-service";
import { queueComplaintAcknowledgementEmail } from "@/lib/email-notifications";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getCurrentSession } from "@/lib/session";
import { complaintSubmissionSchema } from "@/lib/validators/compliance";
import { Complaint } from "@/models";

function generateReferenceNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `GRV-${y}${m}${d}-${suffix}`;
}

export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const rateLimitRes = await enforceRateLimit(req, "complaint", requestId);
  if (rateLimitRes) return rateLimitRes;

  const csrfError = verifyCsrfOrigin(req, requestId);
  if (csrfError) return csrfError;

  try {
    const raw: unknown = await req.json();
    const parsed = complaintSubmissionSchema.parse(raw);

    let session = null;
    try {
      session = await getCurrentSession();
    } catch {
      session = null;
    }

    await connectToDatabase();

    const referenceNumber = generateReferenceNumber();
    const created = await Complaint.create({
      referenceNumber,
      userId: session ? session.userId : null,
      name: parsed.name,
      email: parsed.email,
      phone: parsed.phone,
      orderNumber: parsed.orderNumber ?? null,
      category: parsed.category,
      message: parsed.message,
      status: "open",
      acknowledgedAt: null,
      resolvedAt: null,
      createdAt: new Date(),
    });

    // Queue complaint acknowledgement via BullMQ (falls back to EmailService metadata log if queue unavailable).
    const queuedJobId = await queueComplaintAcknowledgementEmail({
      to: parsed.email,
      customerName: parsed.name,
      referenceNumber,
      category: parsed.category,
      orderNumber: parsed.orderNumber ?? null,
    });

    const emailService = getEmailService();
    const grievanceEmail = process.env.GRIEVANCE_EMAIL?.trim();

    const emailResults = [];
    if (queuedJobId) {
      emailResults.push({
        messageId: `bullmq:${queuedJobId}`,
        emailType: "complaint_customer_copy" as const,
        status: "queued" as const,
      });
    } else {
      const directResult = await emailService.send({
        to: parsed.email,
        subject: `Complaint Received — Reference ${referenceNumber}`,
        text: `Dear ${parsed.name},\n\nWe have received your grievance/complaint (Reference: ${referenceNumber}). Our team will acknowledge it within 48 hours and resolve it within 1 month.\n\nCategory: ${parsed.category}${parsed.orderNumber ? `\nOrder Number: ${parsed.orderNumber}` : ""}\n\nDr. Nambiar's Grievance Team`,
        emailType: "complaint_customer_copy",
        referenceId: referenceNumber,
      });
      emailResults.push(directResult);
    }

    if (grievanceEmail) {
      const alertResult = await emailService.send({
        to: grievanceEmail,
        subject: `New Grievance Submission — ${referenceNumber}`,
        text: `A new grievance has been submitted.\n\nReference: ${referenceNumber}\nCategory: ${parsed.category}\nOrder Number: ${parsed.orderNumber ?? "N/A"}\nStatus: open`,
        emailType: "complaint_grievance_alert",
        referenceId: referenceNumber,
      });
      emailResults.push(alertResult);
    }

    return apiJson(
      {
        referenceNumber: created.referenceNumber,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
        sla: {
          acknowledgeWithinHours: 48,
          resolveWithinDays: 30,
        },
        emailDispatch: emailResults.map((r) => ({
          messageId: r.messageId,
          emailType: r.emailType,
          status: r.status,
        })),
      },
      201
    );
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
