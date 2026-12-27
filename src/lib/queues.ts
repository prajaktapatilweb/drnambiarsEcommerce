import { Queue, type ConnectionOptions, type JobsOptions } from "bullmq";
import { getServerInfraEnv } from "./env";
import type { EmailMessage } from "./email-service";

export const QUEUE_NAMES = {
  email: "dn-email",
  invoice: "dn-invoice",
  webhook: "dn-webhook-processing",
  reconciliation: "dn-reconciliation",
  dlq: "dn-dead-letter",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export interface InvoiceJobData {
  orderId: string;
  orderNumber: string;
  customerEmail?: string;
  notifyCustomer?: boolean;
}

export interface WebhookProcessingJobData {
  webhookEventId: string;
  provider: "razorpay" | "courier";
  eventType: string;
}

export interface ReconciliationJobData {
  hoursBack: number;
  triggeredBy: string;
}

export interface DeadLetterJobData {
  originalQueue: string;
  originalJobId: string | undefined;
  jobName: string;
  failedReason: string;
  attemptsMade: number;
  failedAt: string;
}

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: {
    type: "exponential",
    delay: 5_000,
  },
  removeOnComplete: { age: 60 * 60 * 24, count: 1000 },
  removeOnFail: false,
};

export function getBullMqConnectionOptions(): ConnectionOptions {
  const { VALKEY_URL } = getServerInfraEnv();
  const parsed = new URL(VALKEY_URL);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    username: parsed.username || undefined,
    password: parsed.password || undefined,
    maxRetriesPerRequest: null,
  };
}

declare global {
  var __bullMqQueues:
    | {
        email: Queue<EmailMessage>;
        invoice: Queue<InvoiceJobData>;
        webhook: Queue<WebhookProcessingJobData>;
        reconciliation: Queue<ReconciliationJobData>;
        dlq: Queue<DeadLetterJobData>;
      }
    | undefined;
}

export function getQueues() {
  if (!globalThis.__bullMqQueues) {
    const connection = getBullMqConnectionOptions();
    globalThis.__bullMqQueues = {
      email: new Queue<EmailMessage>(QUEUE_NAMES.email, {
        connection,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
      invoice: new Queue<InvoiceJobData>(QUEUE_NAMES.invoice, {
        connection,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
      webhook: new Queue<WebhookProcessingJobData>(QUEUE_NAMES.webhook, {
        connection,
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
      reconciliation: new Queue<ReconciliationJobData>(QUEUE_NAMES.reconciliation, {
        connection,
        defaultJobOptions: { ...DEFAULT_JOB_OPTIONS, attempts: 3 },
      }),
      dlq: new Queue<DeadLetterJobData>(QUEUE_NAMES.dlq, {
        connection,
        defaultJobOptions: { removeOnComplete: false, removeOnFail: false },
      }),
    };
  }
  return globalThis.__bullMqQueues;
}

/**
 * Safely enqueues a job without crashing user-facing requests if Valkey is temporarily unavailable.
 */
export async function enqueueEmailJob(
  message: EmailMessage,
  opts?: JobsOptions
): Promise<string | null> {
  try {
    const { email } = getQueues();
    const job = await email.add(message.emailType, message, opts);
    return job.id ?? null;
  } catch {
    return null;
  }
}

export async function enqueueInvoiceJob(
  data: InvoiceJobData
): Promise<string | null> {
  try {
    const { invoice } = getQueues();
    const job = await invoice.add("generate-invoice", data, {
      jobId: `invoice-${data.orderId}`,
    });
    return job.id ?? null;
  } catch {
    return null;
  }
}

export async function enqueueWebhookProcessingJob(
  data: WebhookProcessingJobData
): Promise<string | null> {
  try {
    const { webhook } = getQueues();
    const job = await webhook.add(data.eventType, data, {
      jobId: `wh-${data.webhookEventId}`,
    });
    return job.id ?? null;
  } catch {
    return null;
  }
}

export async function enqueueReconciliationJob(
  data: ReconciliationJobData
): Promise<string | null> {
  try {
    const { reconciliation } = getQueues();
    const job = await reconciliation.add("daily-reconcile", data);
    return job.id ?? null;
  } catch {
    return null;
  }
}
