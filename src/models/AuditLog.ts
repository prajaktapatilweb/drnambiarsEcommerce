import mongoose, { Schema, type Model } from "mongoose";
import { USER_ROLES, type UserRole } from "./User";

export interface IAuditLog {
  _id: mongoose.Types.ObjectId;
  actorUserId: mongoose.Types.ObjectId;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string;
  summary: string;
  beforeRedacted: Record<string, unknown> | null;
  afterRedacted: Record<string, unknown> | null;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
    actorRole: {
      type: String,
      enum: USER_ROLES,
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      immutable: true,
    },
    entityType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      immutable: true,
    },
    requestId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
      immutable: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
      immutable: true,
    },
    beforeRedacted: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    afterRedacted: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
    collection: "auditLogs",
    strict: true,
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });

// Enforce immutability at the Mongoose middleware layer.
auditLogSchema.pre(["updateOne", "updateMany", "findOneAndUpdate", "deleteOne", "deleteMany", "findOneAndDelete"], function () {
  throw new Error("auditLogs records are immutable and cannot be modified or deleted.");
});

export const AuditLog: Model<IAuditLog> =
  (mongoose.models.AuditLog as Model<IAuditLog> | undefined) ??
  mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
