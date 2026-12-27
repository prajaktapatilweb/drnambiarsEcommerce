import type { Metadata } from "next";
import { GrievanceForm } from "@/components/storefront/GrievanceForm";

export const metadata: Metadata = {
  title: "Grievance & Complaint Form | Dr. Nambiar's",
  description:
    "Submit a consumer complaint or DPDP grievance to Dr. Nambiar's Grievance Officer.",
};

export default function GrievancePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-stone-950">
          Grievance Redressal &amp; Complaint Form
        </h1>
        <p className="mt-1.5 text-sm text-stone-600">
          Every submission receives a unique reference number. Complaints are
          acknowledged within <strong>48 hours</strong> and resolved within{" "}
          <strong>1 month</strong>.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
          <h2 className="font-semibold text-stone-900">Grievance Officer</h2>
          <ul className="mt-2 space-y-1 text-stone-700">
            <li>Name: [Pending client]</li>
            <li>Email: [Pending client]</li>
            <li>Landline: [Pending client]</li>
            <li>Mobile: [Pending client]</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
          <h2 className="font-semibold text-stone-900">Customer Care Hours</h2>
          <ul className="mt-2 space-y-1 text-stone-700">
            <li>Hours: [Pending client]</li>
            <li>Email: [Pending client]</li>
            <li>Landline: [Pending client]</li>
            <li>Mobile: [Pending client]</li>
          </ul>
        </section>
      </div>

      <GrievanceForm />
    </div>
  );
}
