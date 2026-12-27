import mongoose, { Schema, type Model } from "mongoose";
import { AUTH_PROVIDERS, USER_ROLES, type AuthProvider, type UserRole } from "./User";

export interface ISession {
  _id: mongoose.Types.ObjectId;
  sessionId: string;
  userId: mongoose.Types.ObjectId;
  role: UserRole;
  provider: AuthProvider;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: string | null;
  ipHash: string;
  userAgent: string;
}

const sessionSchema = new Schema<ISession>(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    provider: {
      type: String,
      enum: AUTH_PROVIDERS,
      required: true,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    ipHash: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    userAgent: {
      type: String,
      required: true,
      trim: true,
      maxlength: 512,
      default: "unknown",
    },
  },
  {
    timestamps: false,
    collection: "sessions",
  }
);

// Automatically remove expired session records from MongoDB.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session: Model<ISession> =
  (mongoose.models.Session as Model<ISession> | undefined) ??
  mongoose.model<ISession>("Session", sessionSchema);
