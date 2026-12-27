import type { Metadata } from "next";
import { VerifyEmailPanel } from "@/components/auth/VerifyEmailPanel";

export const metadata: Metadata = {
  title: "Verify Email | Dr. Nambiar's",
  description: "Verify your email address to activate your account.",
};

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-emerald-950">
            Verify your email
          </h1>
          <p className="mt-1.5 text-sm text-stone-600">
            Email verification is required before signing in or placing orders.
          </p>
        </div>

        <VerifyEmailPanel />
      </div>
    </div>
  );
}
