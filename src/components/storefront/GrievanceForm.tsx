"use client";

import { useState, type FormEvent } from "react";
import { complaintSubmissionSchema } from "@/lib/validators/compliance";

const CATEGORY_OPTIONS = [
  { value: "order_issue", label: "Order Issue" },
  { value: "delivery_issue", label: "Delivery Issue" },
  { value: "payment_refund", label: "Payment / Refund" },
  { value: "product_quality", label: "Product Quality" },
  { value: "privacy_data_request", label: "Privacy / Data Request (DPDP)" },
  { value: "other", label: "Other" },
] as const;

interface SubmissionReceipt {
  referenceNumber: string;
  status: string;
  createdAt: string;
  sla: {
    acknowledgeWithinHours: number;
    resolveWithinDays: number;
  };
}

export function GrievanceForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [category, setCategory] = useState<string>("order_issue");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = complaintSubmissionSchema.safeParse({
      name,
      email,
      phone,
      orderNumber: orderNumber.trim() || undefined,
      category,
      message,
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Please check the form fields."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const json = (await res.json().catch(() => null)) as
        | (SubmissionReceipt & { error?: { message?: string } })
        | null;

      if (!res.ok || !json?.referenceNumber) {
        setError(
          json?.error?.message ??
            "Unable to submit your complaint right now. Please try again."
        );
        return;
      }

      setReceipt({
        referenceNumber: json.referenceNumber,
        status: json.status,
        createdAt: json.createdAt,
        sla: json.sla,
      });
      setName("");
      setEmail("");
      setPhone("");
      setOrderNumber("");
      setMessage("");
    } catch {
      setError("Network error while submitting your complaint.");
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-950"
      >
        <h2 className="text-lg font-semibold">Complaint Submitted</h2>
        <p>
          Thank you for reaching out. Your unique reference number is{" "}
          <span className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-emerald-900">
            {receipt.referenceNumber}
          </span>
          .
        </p>
        <p className="text-emerald-900">
          A confirmation copy has been queued for your email address and our
          Grievance Officer. We acknowledge complaints within{" "}
          <strong>{receipt.sla.acknowledgeWithinHours} hours</strong> and aim to
          resolve them within <strong>{receipt.sla.resolveWithinDays} days</strong>{" "}
          (1 month).
        </p>
        <button
          type="button"
          onClick={() => setReceipt(null)}
          className="rounded-lg border border-emerald-800 bg-white px-4 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
        >
          Submit another complaint
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
      noValidate
    >
      <h2 className="text-lg font-semibold text-stone-900">
        Submit a Complaint or Grievance
      </h2>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="grv-name"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Full name
          </label>
          <input
            id="grv-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            placeholder="Your full name"
          />
        </div>

        <div>
          <label
            htmlFor="grv-email"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Email address
          </label>
          <input
            id="grv-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            placeholder="you@example.com"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="grv-phone"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Phone number
          </label>
          <input
            id="grv-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            placeholder="+91 98765 43210"
          />
        </div>

        <div>
          <label
            htmlFor="grv-order"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Order number <span className="font-normal text-stone-500">(optional)</span>
          </label>
          <input
            id="grv-order"
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            placeholder="e.g. DN-2026-0001"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="grv-category"
          className="mb-1 block text-sm font-medium text-stone-800"
        >
          Category
        </label>
        <select
          id="grv-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
        >
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="grv-message"
          className="mb-1 block text-sm font-medium text-stone-800"
        >
          Describe your complaint
        </label>
        <textarea
          id="grv-message"
          required
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
          placeholder="Please include relevant dates, order details, or your data request."
        />
      </div>

      <p className="text-xs text-stone-500">
        Follow-up is handled by email (no ticketing system). A copy with your
        unique reference number is sent to your email and the Grievance Officer.
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-900 disabled:opacity-60 sm:w-auto"
      >
        {submitting ? "Submitting..." : "Submit Grievance"}
      </button>
    </form>
  );
}
