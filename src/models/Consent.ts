import mongoose, { Schema, type Model } from "mongoose";

export const CONSENT_TYPES = [
  "privacy_notice",
  "analytics",
  "age_18_plus",
] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export interface IConsent {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  anonId: string | null;
  type: ConsentType;
  granted: boolean;
  policyVersion: string;
  createdAt: Date;
  withdrawnAt: Date | null;
}

const consentSchema = new Schema<IConsent>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    anonId: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    type: {
      type: String,
      enum: CONSENT_TYPES,
      required: true,
    },
    granted: {
      type: Boolean,
      required: true,
    },
    policyVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: false,
    collection: "consents",
    strict: true,
  }
);

consentSchema.index({ userId: 1, type: 1, createdAt: -1 });
consentSchema.index({ anonId: 1, type: 1, createdAt: -1 });

export const Consent: Model<IConsent> =
  (mongoose.models.Consent as Model<IConsent> | undefined) ??
  mongoose.model<IConsent>("Consent", consentSchema);
