"use client";

import { useEffect, useState, type FormEvent } from "react";

const ROLE_OPTIONS = [
  { value: "store_admin", label: "Store Admin" },
  { value: "catalog_manager", label: "Catalog Manager" },
  { value: "order_shipping_staff", label: "Order / Shipping Staff" },
  { value: "finance_refund_staff", label: "Finance / Refund Staff" },
  { value: "support_staff", label: "Support Staff" },
] as const;

interface StaffMember {
  _id: string;
  email: string;
  name: string;
  role: string;
  provider: string;
  emailVerified: boolean;
  isActive: boolean;
  lastLoginAt?: string | null;
}

export function StaffManager() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("catalog_manager");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadStaff() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/staff", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(json?.error?.message ?? "Unable to load staff accounts.");
        setStaff([]);
        return;
      }
      const json = (await res.json()) as { data?: StaffMember[] };
      setStaff(json.data ?? []);
    } catch {
      setError("Network error while loading staff accounts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStaff();
  }, []);

  async function handleAssign(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), role }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        revokedSessions?: number;
      } | null;
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not assign staff role.");
        return;
      }
      setNotice(
        `Role assigned. Revoked ${json?.revokedSessions ?? 0} active session(s).`
      );
      setEmail("");
      await loadStaff();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(id: string, nextRole: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/staff/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const json = (await res.json().catch(() => null)) as {
      error?: { message?: string };
      revokedSessions?: number;
    } | null;
    if (!res.ok) {
      setError(json?.error?.message ?? "Could not update staff role.");
      return;
    }
    setNotice(
      `Role updated. Revoked ${json?.revokedSessions ?? 0} active session(s).`
    );
    await loadStaff();
  }

  async function handleRemove(id: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/staff/${id}`, {
      method: "DELETE",
    });
    const json = (await res.json().catch(() => null)) as {
      error?: { message?: string };
      revokedSessions?: number;
    } | null;
    if (!res.ok) {
      setError(json?.error?.message ?? "Could not remove staff role.");
      return;
    }
    setNotice(
      `Staff role removed. Revoked ${json?.revokedSessions ?? 0} active session(s).`
    );
    await loadStaff();
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      <form
        onSubmit={handleAssign}
        className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
      >
        <h2 className="mb-3 text-base font-semibold text-stone-900">
          Assign Staff Role (Verified Email Only)
        </h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_220px_auto]">
          <div className="flex flex-col gap-1">
            <label htmlFor="staff-email" className="text-xs font-medium text-stone-700">
              Email Address <span className="text-red-600">*</span>
            </label>
            <input
              id="staff-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. staff@drnambiars.com"
              className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="staff-role" className="text-xs font-medium text-stone-700">
              Staff Role <span className="text-red-600">*</span>
            </label>
            <select
              id="staff-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              {submitting ? "Assigning..." : "Assign Role"}
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-stone-500">
          Staff must sign in via Google (with 2-Step Verification). Assigning, updating, or removing a role immediately revokes all active sessions for that user.
        </p>
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-xs">
        <table className="w-full min-w-[640px] divide-y divide-stone-200 text-left text-sm">
          <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">
                  Loading staff accounts...
                </td>
              </tr>
            ) : staff.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">
                  No staff accounts found.
                </td>
              </tr>
            ) : (
              staff.map((member) => (
                <tr key={member._id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-stone-900">
                      {member.name || "—"}
                    </div>
                    <div className="text-xs text-stone-500">{member.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {member.role === "super_admin" ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
                        Super Admin (env)
                      </span>
                    ) : (
                      <select
                        aria-label={`Change role for ${member.email}`}
                        value={member.role}
                        onChange={(e) =>
                          void handleRoleChange(member._id, e.target.value)
                        }
                        className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs focus:border-emerald-700 focus:outline-none"
                      >
                        {ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-600">
                    {member.provider}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {member.isActive ? (
                      <span className="text-emerald-800">Active</span>
                    ) : (
                      <span className="text-red-700">Inactive</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {member.role !== "super_admin" ? (
                      <button
                        type="button"
                        onClick={() => void handleRemove(member._id)}
                        className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Remove Role
                      </button>
                    ) : (
                      <span className="text-xs text-stone-400">Protected</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
