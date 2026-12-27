import mongoose, { Schema, type Model } from "mongoose";

export const WEBHOOK_PROVIDERS = ["razorpay", "courier"] as const;
export type WebhookProvider = (typeof WEBHOOK_PROVIDERS)[number];

export const WEBHOOK_STATUSES = [
  "received",
  "queued",
  "processed",
  "failed",
] as const;
export type WebhookStatus = (typeof WEBHOOK_STATUSES)[number];

export interface IWebhookEvent {
  _id: mongoose.Types.ObjectId;
  provider: WebhookProvider;
  providerEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  signatureValid: boolean;
  status: WebhookStatus;
  attempts: number;
  lastError: string | null;
  receivedAt: Date;
  processedAt: Date | null;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    provider: {
      type: String,
      enum: WEBHOOK_PROVIDERS,
      required: true,
    },
    providerEventId: {
      type: String,
      required: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    signatureValid: {
      type: Boolean,
      required: true,
    },
    status: {
      type: String,
      enum: WEBHOOK_STATUSES,
      default: "received",
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
    lastError: {
      type: String,
      default: null,
    },
    receivedAt: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    versionKey: false,
    collection: "webhookEvents",
  }
);

WebhookEventSchema.index({ provider: 1, providerEventId: 1 }, { unique: true });
WebhookEventSchema.index({ status: 1, receivedAt: 1 });

export const WebhookEvent: Model<IWebhookEvent> =
  (mongoose.models.WebhookEvent as Model<IWebhookEvent> | undefined) ??
  mongoose.model<IWebhookEvent>("WebhookEvent", WebhookEventSchema);
