"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mergeGuestCartIntoAccount } from "@/lib/guest-cart";
import {
  isFirebaseClientConfigured,
  registerWithEmail,
  signInWithGoogle,
  signOutFirebaseClient,
} from "@/lib/firebase-client";
import {
  PRIVACY_NOTICE_VERSION,
  registerFormSchema,
} from "@/lib/validators/auth";

function getFriendlyFirebaseError(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    switch (code) {
      case "auth/email-already-in-use":
        return "An account with this email already exists. Please sign in instead.";
      case "auth/weak-password":
        return "Choose a stronger password (at least 8 characters).";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Google sign-up was cancelled.";
      case "auth/network-request-failed":
        return "Network error. Please check your internet connection.";
      default:
        break;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Unable to create your account. Please try again.";
}

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [privacyNoticeAccepted, setPrivacyNoticeAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const configured = isFirebaseClientConfigured();

  async function handleGoogleRegister() {
    setError(null);
    if (!isAdultConfirmed) {
      setError("You must confirm that you are 18 years or older to register.");
      return;
    }
    if (!privacyNoticeAccepted) {
      setError("Please acknowledge the Privacy Notice before continuing.");
      return;
    }

    setSubmitting(true);
    try {
      const credential = await signInWithGoogle();
      if (!credential.user.emailVerified) {
        router.push("/verify-email");
        return;
      }
      const idToken = await credential.user.getIdToken(true);
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken,
          isAdultConfirmed: true,
          privacyNoticeAccepted: true,
          privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        await signOutFirebaseClient().catch(() => {});
        setError(json?.error?.message ?? "Could not complete registration.");
        return;
      }
      await mergeGuestCartIntoAccount();
      router.push("/");
      router.refresh();
    } catch (err: unknown) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = registerFormSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
      isAdultConfirmed,
      privacyNoticeAccepted,
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Please review the form fields."
      );
      return;
    }

    setSubmitting(true);
    try {
      await registerWithEmail(
        parsed.data.email,
        parsed.data.password,
        parsed.data.name
      );
      // Do not create a server session until the email is verified.
      router.push("/verify-email");
    } catch (err: unknown) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {!configured && (
        <div
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Firebase client credentials are not configured in this environment yet.
          Set <code className="font-mono text-xs">NEXT_PUBLIC_FIREBASE_*</code>{" "}
          in <code className="font-mono text-xs">.env.local</code> to enable
          registration.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* Plain-language DPDP Privacy Notice */}
      <section
        aria-labelledby="dpdp-notice-heading"
        className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs leading-relaxed text-stone-700"
      >
        <h2
          id="dpdp-notice-heading"
          className="mb-1.5 text-sm font-semibold text-emerald-950"
        >
          Plain Privacy Notice (DPDP Act, 2023)
        </h2>
        <p className="mb-1.5">
          <strong>What we collect:</strong> Your name, email address, and sign-in
          method. We never store your password (authentication is handled by
          Google Firebase). When you place an order, we also collect your
          shipping address and phone number.
        </p>
        <p className="mb-1.5">
          <strong>Why we use it:</strong> To verify your account, prevent fraud,
          fulfil orders across India, issue GST invoices, and meet legal record
          retention rules. We do not send marketing emails.
        </p>
        <p>
          <strong>Your rights &amp; contact:</strong> You can request access,
          correction, or deletion of your account data via our{" "}
          <Link href="/contact" className="font-medium text-emerald-800 underline">
            Contact / Grievance page
          </Link>
          . Read the full draft{" "}
          <Link href="/privacy" className="font-medium text-emerald-800 underline">
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-3.5">
        <label className="flex items-start gap-2.5 text-sm text-stone-800">
          <input
            type="checkbox"
            checked={isAdultConfirmed}
            onChange={(e) => setIsAdultConfirmed(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
          />
          <span>
            I confirm that I am <strong>18 years of age or older</strong>.
          </span>
        </label>

        <label className="flex items-start gap-2.5 text-sm text-stone-800">
          <input
            type="checkbox"
            checked={privacyNoticeAccepted}
            onChange={(e) => setPrivacyNoticeAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
          />
          <span>
            I have read and understood the Privacy Notice above.
          </span>
        </label>
      </div>

      <button
        type="button"
        onClick={handleGoogleRegister}
        disabled={submitting || !configured}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 shadow-xs transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
          />
        </svg>
        Register with Google
      </button>

      <div className="relative flex items-center">
        <div className="grow border-t border-stone-200" />
        <span className="shrink-0 px-3 text-xs uppercase tracking-wide text-stone-500">
          or register with email
        </span>
        <div className="grow border-t border-stone-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="register-name"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Full name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            placeholder="Your full name"
          />
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Email address
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            placeholder="At least 8 characters"
          />
        </div>

        <div>
          <label
            htmlFor="register-confirm-password"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Confirm password
          </label>
          <input
            id="register-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            placeholder="Re-enter your password"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !configured}
          className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Creating account..." : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm text-stone-600">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-emerald-800 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
