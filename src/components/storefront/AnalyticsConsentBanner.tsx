"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { hasAnalyticsConsentCookie } from "@/lib/analytics";
import { ANALYTICS_CONSENT_VERSION } from "@/lib/validators/compliance";

function hasDecidedCookie(): boolean {
  if (typeof document === "undefined") {
    return true;
  }
  return document.cookie
    .split(";")
    .some((part) => part.trim().startsWith("dn_analytics_consent="));
}

async function saveAnalyticsConsent(granted: boolean): Promise<boolean> {
  const res = await fetch("/api/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      granted,
      policyVersion: ANALYTICS_CONSENT_VERSION,
    }),
  });
  return res.ok;
}

export function AnalyticsConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [analyticsChecked, setAnalyticsChecked] = useState(false); // Always unticked by default
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!hasDecidedCookie()) {
      setVisible(true);
    }
  }, []);

  if (!visible) {
    return null;
  }

  async function handleSave(granted: boolean) {
    setSaving(true);
    try {
      await saveAnalyticsConsent(granted);
      setVisible(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside
      aria-label="Analytics consent preferences"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200 bg-white/98 p-4 shadow-lg backdrop-blur"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5 text-xs text-stone-700 sm:text-sm">
          <p className="font-medium text-stone-900">
            Privacy &amp; Optional Analytics Consent (DPDP Act)
          </p>
          <p className="text-xs text-stone-600">
            We only use essential cookies for sign-in and cart security. Optional
            analytics never receives product names or personal details. You can
            withdraw consent anytime on your{" "}
            <Link href="/account" className="text-emerald-800 underline">
              Account
            </Link>{" "}
            page.
          </p>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-800">
            <input
              type="checkbox"
              checked={analyticsChecked}
              onChange={(e) => setAnalyticsChecked(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
            />
            Allow optional privacy-safe analytics (unticked by default)
          </label>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60"
          >
            Essential Only
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(analyticsChecked)}
            className="rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            Save Preference
          </button>
        </div>
      </div>
    </aside>
  );
}

export function AnalyticsConsentToggle() {
  const [granted, setGranted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setGranted(hasAnalyticsConsentCookie(document.cookie));
  }, []);

  async function handleToggle(nextGranted: boolean) {
    setSaving(true);
    setStatus(null);
    try {
      const ok = await saveAnalyticsConsent(nextGranted);
      if (ok) {
        setGranted(nextGranted);
        setStatus(
          nextGranted
            ? "Optional analytics consent granted."
            : "Optional analytics consent withdrawn. Only essential cookies are active."
        );
      } else {
        setStatus("Unable to update your preference right now.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-stone-900">
            Optional Analytics Consent
          </h3>
          <p className="mt-1 text-xs text-stone-600">
            Starts unticked by default. No product names are ever sent to
            analytics or logs.
          </p>
        </div>
        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-stone-800">
          <input
            type="checkbox"
            checked={granted}
            disabled={saving}
            onChange={(e) => void handleToggle(e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
          />
          {granted ? "Allowed" : "Off"}
        </label>
      </div>
      {granted && (
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleToggle(false)}
          className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-60"
        >
          Withdraw analytics consent
        </button>
      )}
      {status && (
        <p role="status" className="text-xs text-emerald-800">
          {status}
        </p>
      )}
    </div>
  );
}
