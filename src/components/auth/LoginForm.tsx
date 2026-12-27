"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mergeGuestCartIntoAccount } from "@/lib/guest-cart";
import {
  isFirebaseClientConfigured,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebaseClient,
} from "@/lib/firebase-client";
import { loginFormSchema } from "@/lib/validators/auth";

function getSafeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }
  return raw;
}

function getFriendlyFirebaseError(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Invalid email or password.";
      case "auth/too-many-requests":
        return "Too many failed attempts. Please wait a moment and try again.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Google sign-in was cancelled.";
      case "auth/network-request-failed":
        return "Network error. Please check your internet connection.";
      default:
        break;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return "Unable to sign in. Please try again.";
}

export function LoginForm({ nextPath }: { nextPath: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const safeNext = getSafeRedirectPath(nextPath);
  const configured = isFirebaseClientConfigured();

  async function exchangeToken(idToken: string): Promise<boolean> {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      await signOutFirebaseClient().catch(() => {});
      setError(
        json?.error?.message ?? "Could not establish a secure session."
      );
      return false;
    }

    await mergeGuestCartIntoAccount();

    router.push(safeNext);
    router.refresh();
    return true;
  }

  async function handleGoogleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const credential = await signInWithGoogle();
      if (!credential.user.emailVerified) {
        router.push("/verify-email");
        return;
      }
      const idToken = await credential.user.getIdToken(true);
      await exchangeToken(idToken);
    } catch (err: unknown) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmailLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your login details.");
      return;
    }

    setSubmitting(true);
    try {
      const credential = await signInWithEmail(
        parsed.data.email,
        parsed.data.password
      );
      if (!credential.user.emailVerified) {
        router.push("/verify-email");
        return;
      }
      const idToken = await credential.user.getIdToken(true);
      await exchangeToken(idToken);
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
          in <code className="font-mono text-xs">.env.local</code> to enable live
          sign-in.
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

      <button
        type="button"
        onClick={handleGoogleLogin}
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
        Continue with Google
      </button>

      <p className="text-center text-xs text-stone-500">
        Store owners and staff must sign in with Google (with 2-Step Verification enabled).
      </p>

      <div className="relative flex items-center">
        <div className="grow border-t border-stone-200" />
        <span className="shrink-0 px-3 text-xs uppercase tracking-wide text-stone-500">
          or customer email sign-in
        </span>
        <div className="grow border-t border-stone-200" />
      </div>

      <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Email address
          </label>
          <input
            id="login-email"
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
            htmlFor="login-password"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-700 focus:outline-none"
            placeholder="Enter your password"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !configured}
          className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="text-center text-sm text-stone-600">
        New customer?{" "}
        <Link
          href="/register"
          className="font-medium text-emerald-800 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
