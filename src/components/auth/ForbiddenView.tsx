import Link from "next/link";
import { ROLE_LABELS, isStaffRole, type UserRole } from "@/lib/roles";

interface ForbiddenViewProps {
  userRole: UserRole;
  requestedPath?: string;
}

export function ForbiddenView({ userRole, requestedPath }: ForbiddenViewProps) {
  const showAdminLink = isStaffRole(userRole);

  return (
    <section
      role="alert"
      className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
          />
        </svg>
      </div>

      <p className="text-xs font-semibold uppercase tracking-wider text-red-700">
        403 Forbidden
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">
        Access denied
      </h1>
      <p className="mt-2 text-sm text-stone-600">
        Your current role (
        <span className="font-medium text-stone-900">
          {ROLE_LABELS[userRole]}
        </span>
        ) does not have permission to view{" "}
        {requestedPath ? (
          <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-800">
            {requestedPath}
          </code>
        ) : (
          "this page"
        )}
        .
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {showAdminLink && (
          <Link
            href="/admin"
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-900"
          >
            Back to Dashboard
          </Link>
        )}
        <Link
          href="/"
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition hover:bg-stone-50"
        >
          Go to Storefront
        </Link>
      </div>
    </section>
  );
}
