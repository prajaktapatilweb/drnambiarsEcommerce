import Link from "next/link";

export function StoreFooter() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white text-sm text-stone-600">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-stone-900">Dr. Nambiar&apos;s</h2>
          <p>
            Legal Entity Name: <span className="font-medium text-stone-800">[Pending client]</span>
          </p>
          <p>
            Registered Address: <span className="font-medium text-stone-800">[Pending client]</span>
          </p>
          <p>Website: https://www.drnambiars.com/</p>
          <p className="text-xs text-stone-500">All of India · INR (₹) · 18+ customers only · Prepaid only (no COD)</p>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-stone-900">Policies &amp; Info</h3>
          <ul className="space-y-1.5">
            <li><Link href="/about" className="hover:text-emerald-800">About Us</Link></li>
            <li><Link href="/contact" className="hover:text-emerald-800">Contact &amp; Grievance</Link></li>
            <li><Link href="/grievance" className="hover:text-emerald-800">Submit a Complaint</Link></li>
            <li><Link href="/account" className="hover:text-emerald-800">Account &amp; Privacy Preferences</Link></li>
            <li><Link href="/privacy" className="hover:text-emerald-800">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-emerald-800">Terms &amp; Conditions</Link></li>
            <li><Link href="/shipping" className="hover:text-emerald-800">Shipping Policy</Link></li>
            <li><Link href="/returns" className="hover:text-emerald-800">Cancellation, Returns &amp; Refunds</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-stone-900">Customer Care</h3>
          <p>Email: [Pending client]</p>
          <p>Landline: [Pending client]</p>
          <p>Mobile: [Pending client]</p>
          <p>Hours: [Pending client]</p>
        </div>

        <div className="space-y-2">
          <h3 className="font-semibold text-stone-900">Grievance Officer</h3>
          <p>Name: [Pending client]</p>
          <p>Email: [Pending client]</p>
          <p>Landline: [Pending client]</p>
          <p>Mobile: [Pending client]</p>
          <p className="text-xs text-stone-500">
            Complaints acknowledged within 48 hours and resolved within 1 month.
          </p>
        </div>
      </div>
      <div className="border-t border-stone-100 py-4 text-center text-xs text-stone-500">
        © {new Date().getFullYear()} Dr. Nambiar&apos;s [Legal Name Pending Client]. Prices are inclusive of GST.
      </div>
    </footer>
  );
}
