import { Worker, type Job } from "bullmq";
import { connectToDatabase } from "../lib/db";
import {
  EmailRateLimitError,
  getEmailService,
  type EmailMessage,
} from "../lib/email-service";
import { queueOrderConfirmationEmail } from "../lib/email-notifications";
import { generateOrderInvoicePdf, saveInvoicePdfToDisk } from "../lib/invoice-pdf";
import { logger } from "../lib/logger";
import {
  QUEUE_NAMES,
  getBullMqConnectionOptions,
  getQueues,
  type InvoiceJobData,
  type ReconciliationJobData,
  type WebhookProcessingJobData,
} from "../lib/queues";
import { reconcileRazorpayWindow } from "../lib/reconciliation";
import { markOrderPaidOrAutoRefund } from "../lib/order-settlement";
import { getCourierProvider } from "../lib/shipping";
import { applyTrackingUpdateFromWebhook } from "../lib/shipping/shipment-service";
import { Order, User, WebhookEvent } from "../models";

async function forwardToDeadLetter(
  queueName: string,
  job: Job | undefined,
  err: Error
): Promise<void> {
  if (!job) return;
  const maxAttempts = job.opts.attempts ?? 1;
  if (job.attemptsMade < maxAttempts) {
    return;
  }

  logger.error(
    {
      event: "job_moved_to_dlq",
      queue: queueName,
      jobId: job.id,
      jobName: job.name,
      attemptsMade: job.attemptsMade,
      errorMessage: err.message,
    },
    "Job permanently failed and moved to DLQ"
  );

  try {
    const { dlq } = getQueues();
    await dlq.add("dead-letter", {
      originalQueue: queueName,
      originalJobId: job.id,
      jobName: job.name,
      failedReason: err.message.slice(0, 500),
      attemptsMade: job.attemptsMade,
      failedAt: new Date().toISOString(),
    });
  } catch (dlqErr: unknown) {
    logger.error(
      {
        event: "dlq_enqueue_failed",
        queue: queueName,
        errorMessage: dlqErr instanceof Error ? dlqErr.message : String(dlqErr),
      },
      "Failed to enqueue job into DLQ"
    );
  }
}

async function startWorkers() {
  const connection = getBullMqConnectionOptions();
  logger.info({ event: "worker_boot" }, "Starting Dr. Nambiar BullMQ workers");

  // 1. Email queue worker
  const emailWorker = new Worker<EmailMessage>(
    QUEUE_NAMES.email,
    async (job) => {
      const emailService = getEmailService();
      try {
        const result = await emailService.send(job.data);
        logger.info(
          {
            event: "email_job_done",
            jobId: job.id,
            emailType: job.data.emailType,
            status: result.status,
            provider: result.provider,
          },
          "Email job processed"
        );
        return result;
      } catch (err: unknown) {
        if (err instanceof EmailRateLimitError) {
          logger.warn(
            {
              event: "email_rate_limited",
              jobId: job.id,
              emailType: job.data.emailType,
              provider: err.provider,
            },
            "Email provider rate-limited; leaving job queued for retry"
          );
        }
        throw err;
      }
    },
    {
      connection,
      concurrency: 2,
      limiter: { max: 10, duration: 10_000 },
    }
  );

  // 2. Invoice PDF generation queue worker
  const invoiceWorker = new Worker<InvoiceJobData>(
    QUEUE_NAMES.invoice,
    async (job) => {
      await connectToDatabase();
      const order = await Order.findById(job.data.orderId).lean();
      if (!order) {
        throw new Error(`Order ${job.data.orderId} not found for invoice generation`);
      }

      const pdf = await generateOrderInvoicePdf(order);
      const savedPath = await saveInvoicePdfToDisk(pdf);

      if (job.data.notifyCustomer !== false) {
        let recipientEmail = job.data.customerEmail;
        let customerName = order.shippingAddressSnapshot.recipient;
        if (!recipientEmail) {
          const user = await User.findById(order.userId).select({ email: 1, name: 1 }).lean();
          recipientEmail = user?.email;
          if (user?.name) customerName = user.name;
        }
        if (recipientEmail) {
          await queueOrderConfirmationEmail({
            to: recipientEmail,
            customerName,
            orderNumber: order.orderNumber,
            orderId: order._id.toString(),
            grandTotalPaise: order.grandTotalPaise,
            invoiceNumber: order.invoiceNumber,
            invoicePdf: {
              filename: pdf.filename,
              contentBase64: pdf.buffer.toString("base64"),
              contentType: "application/pdf",
            },
          });
        }
      }

      logger.info(
        {
          event: "invoice_job_done",
          jobId: job.id,
          orderNumber: order.orderNumber,
          invoiceNumber: pdf.invoiceNumber,
          usesEmbeddedUtf8Font: pdf.usesEmbeddedUtf8Font,
        },
        "GST invoice PDF generated"
      );

      return { invoiceNumber: pdf.invoiceNumber, savedPath };
    },
    { connection, concurrency: 2 }
  );

  // 3. Durable webhook processing worker
  const webhookWorker = new Worker<WebhookProcessingJobData>(
    QUEUE_NAMES.webhook,
    async (job) => {
      await connectToDatabase();
      const doc = await WebhookEvent.findById(job.data.webhookEventId);
      if (!doc || doc.status === "processed") {
        return { skipped: true };
      }

      if (doc.provider === "razorpay" && doc.eventType === "payment.captured") {
        const payment = (doc.payload.payment as { entity?: Record<string, unknown> } | undefined)
          ?.entity;
        if (
          payment &&
          typeof payment.id === "string" &&
          typeof payment.order_id === "string" &&
          typeof payment.amount === "number" &&
          typeof payment.currency === "string"
        ) {
          await markOrderPaidOrAutoRefund({
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id,
            amountPaise: Math.trunc(payment.amount),
            currency: payment.currency,
            actor: "worker:webhook-razorpay",
          });
        }
      } else if (doc.provider === "courier") {
        const courier = getCourierProvider();
        const parsedEvent = courier.parseWebhook(
          doc.payload,
          JSON.stringify(doc.payload)
        );
        await applyTrackingUpdateFromWebhook({
          ...parsedEvent,
          eventId: doc.providerEventId,
        });
      }

      doc.status = "processed";
      doc.processedAt = new Date();
      doc.lastError = null;
      await doc.save();

      return { processed: true, eventId: doc.providerEventId };
    },
    { connection, concurrency: 4 }
  );

  // 4. Daily reconciliation worker
  const reconciliationWorker = new Worker<ReconciliationJobData>(
    QUEUE_NAMES.reconciliation,
    async (job) => {
      const report = await reconcileRazorpayWindow({
        hoursBack: job.data.hoursBack,
        actor: `worker:${job.data.triggeredBy}`,
      });
      logger.info(
        {
          event: "reconciliation_job_done",
          jobId: job.id,
          isClean: report.isClean,
          discrepanciesCount: report.discrepancies.length,
        },
        "Reconciliation job completed"
      );
      return report;
    },
    { connection, concurrency: 1 }
  );

  const allWorkers = [
    { name: QUEUE_NAMES.email, worker: emailWorker },
    { name: QUEUE_NAMES.invoice, worker: invoiceWorker },
    { name: QUEUE_NAMES.webhook, worker: webhookWorker },
    { name: QUEUE_NAMES.reconciliation, worker: reconciliationWorker },
  ];

  for (const entry of allWorkers) {
    entry.worker.on("failed", (job, err) => {
      void forwardToDeadLetter(entry.name, job, err);
    });
    entry.worker.on("error", (err) => {
      logger.error(
        {
          event: "worker_error",
          queue: entry.name,
          errorMessage: err.message,
        },
        "Worker encountered an error"
      );
    });
  }

  const shutdown = async (signal: string) => {
    logger.info({ event: "worker_shutdown", signal }, "Shutting down BullMQ workers");
    await Promise.allSettled(allWorkers.map((entry) => entry.worker.close()));
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  logger.info(
    {
      event: "worker_ready",
      queues: allWorkers.map((entry) => entry.name),
    },
    "All BullMQ workers initialized and listening"
  );
}

startWorkers().catch((err: unknown) => {
  logger.error(
    {
      event: "worker_fatal",
      errorMessage: err instanceof Error ? err.message : String(err),
    },
    "Worker startup failed"
  );
  process.exit(1);
});
