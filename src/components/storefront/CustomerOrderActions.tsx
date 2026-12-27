"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

interface CustomerOrderActionsProps {
  orderNumber: string;
  canCancel: boolean;
  canRequestReturn: boolean;
  returnWindowDays: number;
  returnDeadlineIso: string | null;
  hasReturnRequest: boolean;
}

export function CustomerOrderActions({
  orderNumber,
  canCancel,
  canRequestReturn,
  returnWindowDays,
  returnDeadlineIso,
  hasReturnRequest,
}: CustomerOrderActionsProps) {
  const router = useRouter();
  const [activeAction, setActiveAction] = useState<"cancel" | "return" | null>(
    null
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!canCancel && !canRequestReturn && !hasReturnRequest) {
    return null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const endpoint =
        activeAction === "cancel"
          ? `/api/orders/${encodeURIComponent(orderNumber)}/cancel`
          : `/api/orders/${encodeURIComponent(orderNumber)}/return`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!res.ok) {
        setError(
          json?.error?.message ?? "Could not process your request. Please try again."
        );
        return;
      }

      setSuccess(
        activeAction === "cancel"
          ? "Your order cancellation request has been processed."
          : "Your return request has been submitted. Our team will follow up via email."
      );
      setReason("");
      setActiveAction(null);
      router.refresh();
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
      <h2 className="text-base font-semibold text-stone-950">Order Actions</h2>

      {hasReturnRequest && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your return request has already been submitted and is awaiting staff
          review and inspection.
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {!activeAction && (canCancel || canRequestReturn) && (
        <div className="flex flex-wrap items-center gap-3">
          {canCancel && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setActiveAction("cancel");
              }}
              className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 transition hover:bg-red-50"
            >
              Request Cancellation
            </button>
          )}
          {canRequestReturn && (
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setActiveAction("return");
                }}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-50"
              >
                Request Return
              </button>
              {returnDeadlineIso && (
                <span className="text-[11px] text-stone-500">
                  Eligible within {returnWindowDays} days of delivery (until{" "}
                  {new Date(returnDeadlineIso).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                  ).
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {activeAction && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <h3 className="text-sm font-semibold text-stone-900">
            {activeAction === "cancel"
              ? "Cancel Order Before Dispatch"
              : "Request a Return"}
          </h3>
          <div>
            <label
              htmlFor="order-action-reason"
              className="mb-1 block text-xs font-medium text-stone-700"
            >
              Reason *
            </label>
            <textarea
              id="order-action-reason"
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                activeAction === "cancel"
                  ? "Briefly let us know why you want to cancel..."
                  : "Describe the issue or reason for requesting a return..."
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                activeAction === "cancel"
                  ? "bg-red-700 hover:bg-red-800"
                  : "bg-emerald-800 hover:bg-emerald-900"
              }`}
            >
              {submitting
                ? "Submitting..."
                : activeAction === "cancel"
                  ? "Confirm Cancellation"
                  : "Submit Return Request"}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveAction(null);
                setReason("");
                setError(null);
              }}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
            >
              Keep Order
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
