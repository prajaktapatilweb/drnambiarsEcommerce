import mongoose, { Schema, type Model } from "mongoose";

export const EMAIL_LOG_STATUSES = [
  "queued",
  "sent",
  "delivered",
  "bounced",
  "failed",
  "deferred",
] as const;
export type EmailLogStatus = (typeof EMAIL_LOG_STATUSES)[number];

/**
 * DPDP >= 1 year email metadata retention record.
 * Never stores email bodies or raw full recipient addresses.
 */
export interface IEmailLog {
  _id: mongoose.Types.ObjectId;
  messageId: string | null;
  emailType: string;
  recipientHash: string;
  recipientMasked: string;
  referenceId: string | null;
  orderId: mongoose.Types.ObjectId | null;
  status: EmailLogStatus;
  provider: string;
  attemptCount: number;
  errorCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const EmailLogSchema = new Schema<IEmailLog>(
  {
    messageId: { type: String, default: null, trim: true },
    emailType: { type: String, required: true, trim: true },
    recipientHash: { type: String, required: true, trim: true },
    recipientMasked: { type: String, required: true, trim: true },
    referenceId: { type: String, default: null, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    status: {
      type: String,
      enum: EMAIL_LOG_STATUSES,
      default: "queued",
      required: true,
    },
    provider: { type: String, required: true, trim: true },
    attemptCount: {
      type: Number,
      default: 1,
      min: 0,
      validate: Number.isInteger,
    },
    errorCode: { type: String, default: null, trim: true },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "emailLogs",
  }
);

EmailLogSchema.index({ messageId: 1 }, { unique: true, sparse: true });
EmailLogSchema.index({ createdAt: 1 });
EmailLogSchema.index({ status: 1, emailType: 1 });

export const EmailLog: Model<IEmailLog> =
  (mongoose.models.EmailLog as Model<IEmailLog> | undefined) ??
  mongoose.model<IEmailLog>("EmailLog", EmailLogSchema);
