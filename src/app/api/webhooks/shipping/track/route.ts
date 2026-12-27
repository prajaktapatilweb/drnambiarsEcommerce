import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { apiError, apiJson, createRequestId } from "@/lib/api-error";
import { connectToDatabase } from "@/lib/db";
import { getServerShippingEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { enqueueWebhookProcessingJob } from "@/lib/queues";
import { courierWebhookPayloadSchema } from "@/lib/validators/shipping";
import { WebhookEvent } from "@/models";

function verifyApiKeyHeader(
  providedHeader: string | null,
  expectedSecret: string
): boolean {
  if (!providedHeader || !expectedSecret) {
    return false;
  }
  const providedBuf = Buffer.from(providedHeader.trim(), "utf8");
  const expectedBuf = Buffer.from(expectedSecret.trim(), "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Courier tracking webhook receiver.
 * Route path intentionally avoids restricted provider substrings (`shiprocket`, `sr`, `kartrocket`, `kr`).
 * Verifies `x-api-key` against SHIPPING_WEBHOOK_SECRET, persists durably to WebhookEvent inbox,
 * enqueues processing onto BullMQ, and returns HTTP 200 immediately.
 */
export async function POST(req: NextRequest) {
  const requestId = createRequestId(req);

  const shippingEnv = getServerShippingEnv();
  if (!shippingEnv.SHIPPING_WEBHOOK_SECRET) {
    return apiError(
      "BUSINESS_RULE_ERROR",
      "Shipping webhook secret is not configured.",
      503,
      requestId
    );
  }

  const providedApiKey = req.headers.get("x-api-key");
  if (!verifyApiKeyHeader(providedApiKey, shippingEnv.SHIPPING_WEBHOOK_SECRET)) {
    logger.warn(
      { event: "tracking_webhook_invalid_key", requestId },
      "Rejected tracking webhook with invalid x-api-key"
    );
    return apiError(
      "FORBIDDEN",
      "Invalid webhook authentication key.",
      403,
      requestId
    );
  }

  const rawBody = await req.text();
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return apiError("VALIDATION_ERROR", "Invalid JSON body.", 400, requestId);
  }

  const parsed = courierWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid tracking webhook payload.",
      400,
      requestId
    );
  }

  const providerEventId = createHash("sha256").update(rawBody).digest("hex");
  const rawStatus =
    typeof parsed.data.current_status === "string"
      ? parsed.data.current_status
      : typeof parsed.data.shipment_status === "string"
        ? parsed.data.shipment_status
        : "tracking.update";
  const eventType = `tracking:${rawStatus.trim().toLowerCase().slice(0, 64) || "update"}`;

  await connectToDatabase();

  let webhookDoc;
  try {
    webhookDoc = await WebhookEvent.create({
      provider: "courier",
      providerEventId,
      eventType,
      payload: { ...parsed.data, __rawBodyHash: providerEventId },
      signatureValid: true,
      status: "received",
      attempts: 0,
      receivedAt: new Date(),
    });
  } catch (error: unknown) {
    const maybeMongo = error as { code?: number };
    if (maybeMongo?.code === 11000) {
      return apiJson({ received: true, duplicate: true }, 200);
    }
    return apiError(
      "INTERNAL_ERROR",
      "Could not persist tracking webhook event.",
      500,
      requestId
    );
  }

  const jobId = await enqueueWebhookProcessingJob({
    webhookEventId: webhookDoc._id.toString(),
    provider: "courier",
    eventType,
  });

  if (jobId) {
    await WebhookEvent.updateOne(
      { _id: webhookDoc._id },
      { $set: { status: "queued" } }
    );
  } else {
    logger.warn(
      {
        event: "tracking_webhook_enqueue_deferred",
        webhookEventId: webhookDoc._id.toString(),
        requestId,
      },
      "Tracking webhook persisted; BullMQ enqueue failed and awaits replay"
    );
  }

  return apiJson(
    {
      received: true,
      duplicate: false,
      queued: Boolean(jobId),
      eventId: providerEventId,
    },
    200
  );
}
