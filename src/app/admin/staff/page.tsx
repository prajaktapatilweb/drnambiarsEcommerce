import { StaffManager } from "@/components/admin/StaffManager";

export default function AdminStaffPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          Staff &amp; Role Management
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Super Admin only. Assign, update, or remove roles for verified Google accounts. Changes immediately revoke active sessions.
        </p>
      </div>
      <StaffManager />
    </div>
  );
}
