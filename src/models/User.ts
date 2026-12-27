import mongoose, { Schema, type Model } from "mongoose";

export const USER_ROLES = [
  "super_admin",
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
  "customer",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const STAFF_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "super_admin",
  "store_admin",
  "catalog_manager",
  "order_shipping_staff",
  "finance_refund_staff",
  "support_staff",
]);

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.has(role);
}

export const AUTH_PROVIDERS = ["google", "password"] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

export interface IUser {
  _id: mongoose.Types.ObjectId;
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  provider: AuthProvider;
  role: UserRole;
  isActive: boolean;
  name: string;
  phone?: string;
  isAdultConfirmed: boolean;
  ageConfirmedAt: Date | null;
  privacyNoticeVersion: string | null;
  privacyNoticeAcceptedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    provider: {
      type: String,
      enum: AUTH_PROVIDERS,
      required: true,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: "customer",
      index: true,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
    },
    isAdultConfirmed: {
      type: Boolean,
      required: true,
      default: false,
    },
    ageConfirmedAt: {
      type: Date,
      default: null,
    },
    privacyNoticeVersion: {
      type: String,
      trim: true,
      maxlength: 32,
      default: null,
    },
    privacyNoticeAcceptedAt: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "users",
  }
);

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ??
  mongoose.model<IUser>("User", userSchema);
