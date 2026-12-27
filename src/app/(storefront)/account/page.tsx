import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsConsentToggle } from "@/components/storefront/AnalyticsConsentBanner";
import { getCurrentSession, type ActiveSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "My Account & Privacy | Dr. Nambiar's",
  description:
    "View your account status, manage analytics consent, and review DPDP data rights.",
};

export default async function AccountPage() {
  let session: ActiveSession | null = null;
  try {
    session = await getCurrentSession();
  } catch {
    session = null;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-stone-950">
          My Account
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Manage your profile, privacy preferences, and data rights.
        </p>
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        {session ? (
          <div className="space-y-2 text-sm text-stone-700">
            <h2 className="text-base font-semibold text-stone-900">
              Signed-In Profile
            </h2>
            <p>
              <strong>Name:</strong> {session.name || "—"}
            </p>
            <p>
              <strong>Email:</strong> {session.email} (verified)
            </p>
            <p>
              <strong>Sign-in method:</strong> {session.provider}
            </p>
            <div className="pt-3">
              <Link
                href="/account/orders"
                className="inline-flex rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-900"
              >
                View My Orders
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-stone-700">
            <h2 className="text-base font-semibold text-stone-900">
              You are not signed in
            </h2>
            <p>Sign in with your verified account to view orders and details.</p>
            <div className="flex gap-3 pt-1">
              <Link
                href="/login"
                className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                Create account
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* DPDP Data Rights Notice (staff-handled, no self-service portal) */}
      <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 text-sm text-stone-800">
        <h2 className="text-base font-semibold text-emerald-950">
          Your Personal Data Rights (DPDP Act, 2023)
        </h2>
        <p>
          Under India&apos;s Digital Personal Data Protection (DPDP) Act, you may
          request to:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-stone-700">
          <li>
            <strong>View</strong> the personal data we hold about you
          </li>
          <li>
            <strong>Correct</strong> inaccurate or outdated personal information
          </li>
          <li>
            <strong>Delete</strong> your personal data (subject to statutory order
            and GST tax record retention requirements)
          </li>
          <li>
            <strong>Name a nominee</strong> to exercise your rights in the event
            of death or incapacity
          </li>
        </ul>
        <p className="text-xs leading-relaxed text-stone-700">
          These requests are <strong>handled manually by our staff</strong> (there
          is no automated self-service portal). To submit a request, please email
          our Grievance Officer at{" "}
          <span className="font-medium text-stone-900">[Pending client]</span>{" "}
          from your registered email address, or use our{" "}
          <Link href="/grievance" className="font-medium text-emerald-800 underline">
            Grievance / Complaint form
          </Link>
          .
        </p>
      </section>

      <AnalyticsConsentToggle />
    </div>
  );
}
