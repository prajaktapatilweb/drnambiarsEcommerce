"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import {
  getFirebaseAuthClient,
  isFirebaseClientConfigured,
  resendVerificationEmail,
  signOutFirebaseClient,
} from "@/lib/firebase-client";
import { PRIVACY_NOTICE_VERSION } from "@/lib/validators/auth";

export function VerifyEmailPanel() {
  const router = useRouter();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const configured = isFirebaseClientConfigured();

  useEffect(() => {
    if (!configured) {
      return;
    }
    const auth = getFirebaseAuthClient();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return unsubscribe;
  }, [configured]);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function handleCheckVerified() {
    setError(null);
    setStatusMessage(null);
    if (!firebaseUser) {
      setError("Please sign in again to check your verification status.");
      return;
    }

    setBusy(true);
    try {
      await firebaseUser.reload();
      if (!firebaseUser.emailVerified) {
        setError(
          "Your email is still not verified. Please click the verification link in your inbox and try again."
        );
        return;
      }

      const idToken = await firebaseUser.getIdToken(true);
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
        setError(
          json?.error?.message ?? "Could not start your verified session."
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Unable to verify status right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setError(null);
    setStatusMessage(null);
    if (!firebaseUser) {
      setError("Please sign in first to resend the verification email.");
      return;
    }
    setBusy(true);
    try {
      await resendVerificationEmail(firebaseUser);
      setStatusMessage("A new verification link has been sent to your email.");
      setCooldown(60);
    } catch {
      setError("Could not resend the email right now. Please wait a minute.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOutFirebaseClient();
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-700">
        {firebaseUser?.email ? (
          <>
            We sent a verification link to{" "}
            <strong className="font-medium text-stone-900">
              {firebaseUser.email}
            </strong>
            . Please open your inbox (and spam folder) and click the link to
            activate your account.
          </>
        ) : (
          "Please open the verification link sent to your email address. Once verified, you can sign in to access your account and place orders."
        )}
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {statusMessage}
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

      <div className="space-y-3">
        <button
          type="button"
          onClick={handleCheckVerified}
          disabled={busy || !configured || !firebaseUser}
          className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Checking..." : "I've verified my email — Continue"}
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={busy || !configured || !firebaseUser || cooldown > 0}
          className="w-full rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {cooldown > 0
            ? `Resend verification email (${cooldown}s)`
            : "Resend verification email"}
        </button>

        <div className="pt-1 text-center text-sm text-stone-600">
          {firebaseUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="font-medium text-emerald-800 hover:underline"
            >
              Sign out / use a different account
            </button>
          ) : (
            <Link
              href="/login"
              className="font-medium text-emerald-800 hover:underline"
            >
              Back to Sign in
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
