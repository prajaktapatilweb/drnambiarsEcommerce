import Link from "next/link";

export default function ContactPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight text-stone-950">Contact &amp; Grievance</h1>
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Customer care &amp; grievance officer contact details are{" "}
        <strong>Pending client</strong> (see docs/QUESTIONS.md). You can submit a
        complaint or DPDP data request using our{" "}
        <Link href="/grievance" className="font-semibold underline">
          Grievance / Complaint Form
        </Link>
        .
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
          <h2 className="font-semibold text-stone-900">Customer Care</h2>
          <ul className="mt-2 space-y-1 text-stone-700">
            <li>Email: [Pending client]</li>
            <li>Landline: [Pending client]</li>
            <li>Mobile: [Pending client]</li>
            <li>Hours: [Pending client]</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
          <h2 className="font-semibold text-stone-900">Grievance Officer</h2>
          <ul className="mt-2 space-y-1 text-stone-700">
            <li>Name: [Pending client]</li>
            <li>Email: [Pending client]</li>
            <li>Landline: [Pending client]</li>
            <li>Mobile: [Pending client]</li>
          </ul>
          <p className="mt-2 text-xs text-stone-500">
            Complaints acknowledged within 48 hours and resolved within 1 month.
          </p>
        </div>
      </div>
    </article>
  );
}
