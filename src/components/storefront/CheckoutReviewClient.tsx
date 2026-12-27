"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { INDIAN_STATES } from "@/lib/indian-states";
import { formatPaiseToInr, type PricingResult } from "@/lib/pricing";

interface SavedAddress {
  id: string;
  recipient: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
  label: string;
  isDefault: boolean;
}

interface ServiceabilityStatus {
  pincode: string;
  loading: boolean;
  serviceable: boolean | null;
  configured: boolean;
  estimatedDeliveryDays: number | null;
  etd: string | null;
  courierName: string | null;
  message?: string;
}

const EMPTY_FORM = {
  recipient: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  pincode: "",
  city: "",
  state: "Kerala",
  label: "Home",
  isDefault: false,
};

export function CheckoutReviewClient() {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [pricing, setPricing] = useState<PricingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingAddress, setSavingAddress] = useState(false);
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [serviceability, setServiceability] =
    useState<ServiceabilityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkServiceability = useCallback(async (pincode: string) => {
    const trimmed = pincode.trim();
    if (!/^[1-9][0-9]{5}$/.test(trimmed)) {
      setServiceability(null);
      return;
    }

    setServiceability({
      pincode: trimmed,
      loading: true,
      serviceable: null,
      configured: true,
      estimatedDeliveryDays: null,
      etd: null,
      courierName: null,
    });

    try {
      const res = await fetch(
        `/api/shipping/serviceability?pincode=${encodeURIComponent(trimmed)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setServiceability({
          pincode: trimmed,
          loading: false,
          serviceable: null,
          configured: false,
          estimatedDeliveryDays: null,
          etd: null,
          courierName: null,
          message: "Unable to verify pincode serviceability right now.",
        });
        return;
      }
      const json = (await res.json()) as {
        serviceable: boolean;
        configured: boolean;
        estimatedDeliveryDays: number | null;
        etd: string | null;
        courierName: string | null;
        message?: string;
      };
      setServiceability({
        pincode: trimmed,
        loading: false,
        serviceable: json.serviceable,
        configured: json.configured,
        estimatedDeliveryDays: json.estimatedDeliveryDays,
        etd: json.etd,
        courierName: json.courierName,
        message: json.message,
      });
    } catch {
      setServiceability({
        pincode: trimmed,
        loading: false,
        serviceable: null,
        configured: false,
        estimatedDeliveryDays: null,
        etd: null,
        courierName: null,
        message: "Network error while checking pincode serviceability.",
      });
    }
  }, []);

  const loadPricing = useCallback(async (addressId: string) => {
    const query = addressId
      ? `?addressId=${encodeURIComponent(addressId)}`
      : "";
    const res = await fetch(`/api/cart${query}`, { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Could not calculate checkout totals.");
    }
    const json = (await res.json()) as { pricing: PricingResult };
    setPricing(json.pricing);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const addrRes = await fetch("/api/addresses", { cache: "no-store" });
      if (!addrRes.ok) {
        throw new Error("Unable to load saved addresses.");
      }
      const addrJson = (await addrRes.json()) as { addresses: SavedAddress[] };
      const list = addrJson.addresses ?? [];
      setAddresses(list);
      const defaultAddr = list.find((a) => a.isDefault) ?? list[0];
      const activeId = defaultAddr?.id ?? "";
      setSelectedAddressId(activeId);
      if (list.length === 0) {
        setShowAddressForm(true);
      }
      if (defaultAddr?.pincode) {
        void checkServiceability(defaultAddr.pincode);
      }
      await loadPricing(activeId);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to load checkout review."
      );
    } finally {
      setLoading(false);
    }
  }, [checkServiceability, loadPricing]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  async function handleSelectAddress(id: string) {
    setSelectedAddressId(id);
    setError(null);
    const chosen = addresses.find((a) => a.id === id);
    if (chosen?.pincode) {
      void checkServiceability(chosen.pincode);
    }
    try {
      await loadPricing(id);
    } catch {
      setError("Could not recalculate delivery charge and GST for this address.");
    }
  }

  async function handleSaveAddress(e: FormEvent) {
    e.preventDefault();
    setSavingAddress(true);
    setError(null);
    try {
      const res = await fetch("/api/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient: form.recipient,
          phone: form.phone,
          addressLine1: form.addressLine1,
          addressLine2: form.addressLine2,
          landmark: form.landmark,
          pincode: form.pincode,
          city: form.city,
          state: form.state,
          country: "India",
          label: form.label,
          isDefault: form.isDefault || addresses.length === 0,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        address?: SavedAddress;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.address) {
        setError(json?.error?.message ?? "Could not save address.");
        return;
      }
      const created = json.address;
      const updated = created.isDefault
        ? [created, ...addresses.map((a) => ({ ...a, isDefault: false }))]
        : [...addresses, created];
      setAddresses(updated);
      setSelectedAddressId(created.id);
      setForm(EMPTY_FORM);
      setShowAddressForm(false);
      void checkServiceability(created.pincode);
      await loadPricing(created.id);
    } catch {
      setError("Network error while saving address.");
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/addresses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError("Could not delete address.");
        return;
      }
      const remaining = addresses.filter((a) => a.id !== id);
      setAddresses(remaining);
      const nextId =
        selectedAddressId === id ? (remaining[0]?.id ?? "") : selectedAddressId;
      setSelectedAddressId(nextId);
      await loadPricing(nextId);
    } catch {
      setError("Network error while deleting address.");
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-sm text-stone-600">
        Loading checkout review and live GST calculation...
      </div>
    );
  }

  if (!pricing || pricing.items.length === 0) {
    return (
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <h2 className="text-xl font-semibold text-stone-900">Your cart is empty</h2>
        <p className="text-sm text-stone-600">
          Add products to your cart before reviewing checkout.
        </p>
        <Link
          href="/catalog"
          className="inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
        >
          Browse catalog
        </Link>
      </div>
    );
  }

  const isServiceabilityBlocked =
    serviceability !== null &&
    !serviceability.loading &&
    serviceability.configured &&
    serviceability.serviceable === false;

  const canProceed =
    isAdultConfirmed &&
    Boolean(selectedAddressId) &&
    pricing.isCheckoutEligible &&
    !isServiceabilityBlocked;

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {pricing.blockingIssues.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
        >
          <p className="font-semibold">Action needed before checkout:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {pricing.blockingIssues.map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
          <Link href="/cart" className="mt-2 inline-block font-semibold underline">
            Return to cart to fix items
          </Link>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Delivery Address */}
          <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-stone-950">
                1. Delivery Address (India only)
              </h2>
              <button
                type="button"
                onClick={() => setShowAddressForm((prev) => !prev)}
                className="text-sm font-medium text-emerald-800 hover:underline"
              >
                {showAddressForm ? "Cancel" : "+ Add new address"}
              </button>
            </div>

            {addresses.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <div
                      key={addr.id}
                      className={`rounded-xl border p-4 text-sm transition ${
                        selected
                          ? "border-emerald-700 bg-emerald-50/50"
                          : "border-stone-200 bg-white"
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="radio"
                          name="delivery-address"
                          checked={selected}
                          onChange={() => void handleSelectAddress(addr.id)}
                          className="mt-1 h-4 w-4 text-emerald-800 focus:ring-emerald-700"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-stone-900">
                              {addr.recipient}
                            </span>
                            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-700">
                              {addr.label}
                            </span>
                          </div>
                          <p className="text-xs text-stone-700">
                            {addr.addressLine1}
                            {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                            {addr.landmark ? ` (${addr.landmark})` : ""}
                          </p>
                          <p className="text-xs text-stone-700">
                            {addr.city}, {addr.state} — {addr.pincode}
                          </p>
                          <p className="text-xs text-stone-500">{addr.phone}</p>
                        </div>
                      </label>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleDeleteAddress(addr.id)}
                          className="text-xs text-stone-500 hover:text-red-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {showAddressForm && (
              <form
                onSubmit={handleSaveAddress}
                className="grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2"
              >
                <div>
                  <label htmlFor="addr-recipient" className="mb-1 block text-xs font-medium text-stone-700">
                    Recipient name *
                  </label>
                  <input
                    id="addr-recipient"
                    required
                    value={form.recipient}
                    onChange={(e) => setForm({ ...form, recipient: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-phone" className="mb-1 block text-xs font-medium text-stone-700">
                    Mobile number (10 digits) *
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    required
                    placeholder="9876543210"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="addr-line1" className="mb-1 block text-xs font-medium text-stone-700">
                    Address line 1 *
                  </label>
                  <input
                    id="addr-line1"
                    required
                    value={form.addressLine1}
                    onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-line2" className="mb-1 block text-xs font-medium text-stone-700">
                    Address line 2 (optional)
                  </label>
                  <input
                    id="addr-line2"
                    value={form.addressLine2}
                    onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-landmark" className="mb-1 block text-xs font-medium text-stone-700">
                    Landmark (optional)
                  </label>
                  <input
                    id="addr-landmark"
                    value={form.landmark}
                    onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-pincode" className="mb-1 block text-xs font-medium text-stone-700">
                    Pincode (6 digits) *
                  </label>
                  <input
                    id="addr-pincode"
                    required
                    pattern="[1-9][0-9]{5}"
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-city" className="mb-1 block text-xs font-medium text-stone-700">
                    City / Town *
                  </label>
                  <input
                    id="addr-city"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="addr-state" className="mb-1 block text-xs font-medium text-stone-700">
                    State / UT *
                  </label>
                  <select
                    id="addr-state"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="addr-label" className="mb-1 block text-xs font-medium text-stone-700">
                    Label
                  </label>
                  <input
                    id="addr-label"
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="flex items-center sm:col-span-2">
                  <label className="flex items-center gap-2 text-xs text-stone-700">
                    <input
                      type="checkbox"
                      checked={form.isDefault}
                      onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                      className="h-4 w-4 rounded border-stone-300 text-emerald-800"
                    />
                    Set as default address
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={savingAddress}
                    className="rounded-lg bg-emerald-800 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {savingAddress ? "Saving..." : "Save & Use Address"}
                  </button>
                </div>
              </form>
            )}

            {serviceability && (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border px-4 py-3 text-xs ${
                  serviceability.loading
                    ? "border-stone-200 bg-stone-50 text-stone-600"
                    : !serviceability.configured
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : serviceability.serviceable
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-red-200 bg-red-50 text-red-800"
                }`}
              >
                {serviceability.loading ? (
                  <span>
                    Checking delivery serviceability for pincode{" "}
                    <strong>{serviceability.pincode}</strong>...
                  </span>
                ) : !serviceability.configured ? (
                  <span>
                    <strong>Pincode {serviceability.pincode}:</strong>{" "}
                    {serviceability.message ??
                      "Live courier serviceability check is pending configuration."}
                  </span>
                ) : serviceability.serviceable ? (
                  <span>
                    <strong>Serviceable ({serviceability.pincode}):</strong>{" "}
                    Delivery available
                    {serviceability.estimatedDeliveryDays
                      ? ` in approx. ${serviceability.estimatedDeliveryDays} day${serviceability.estimatedDeliveryDays === 1 ? "" : "s"}`
                      : ""}
                    {serviceability.etd ? ` (ETA: ${serviceability.etd})` : ""}
                    {serviceability.courierName
                      ? ` via ${serviceability.courierName}`
                      : ""}
                    .
                  </span>
                ) : (
                  <span>
                    <strong>Not serviceable ({serviceability.pincode}):</strong>{" "}
                    {serviceability.message ??
                      "Delivery is currently not available to this pincode. Please select another address."}
                  </span>
                )}
              </div>
            )}
          </section>

          {/* Itemized GST Review */}
          <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-lg font-semibold text-stone-950">
              2. Itemized Order &amp; GST Breakdown
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-stone-700">
                <thead className="border-b border-stone-200 text-stone-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Item</th>
                    <th className="px-2 py-2 font-medium">HSN / GST</th>
                    <th className="px-2 py-2 text-right font-medium">Qty</th>
                    <th className="px-2 py-2 text-right font-medium">Taxable</th>
                    <th className="px-2 py-2 text-right font-medium">Tax</th>
                    <th className="py-2 pl-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {pricing.items.map((item) => (
                    <tr key={`${item.productId}:${item.variantId}`}>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-stone-900">
                          {item.productName}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {item.variantLabel}
                          {item.isOnSale && item.lowestPrior30dPaise !== null
                            ? ` · 30d low: ${formatPaiseToInr(item.lowestPrior30dPaise)}`
                            : ""}
                        </div>
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap">
                        {item.hsnCode || "[Pending]"} · {item.gstPercent}%
                      </td>
                      <td className="px-2 py-3 text-right">{item.qty}</td>
                      <td className="px-2 py-3 text-right">
                        {formatPaiseToInr(item.taxablePaise)}
                      </td>
                      <td className="px-2 py-3 text-right whitespace-nowrap">
                        {pricing.taxMode === "intra_state"
                          ? `CGST ${formatPaiseToInr(item.cgstPaise)} + SGST ${formatPaiseToInr(item.sgstPaise)}`
                          : `${pricing.taxMode === "inter_state" ? "IGST " : ""}${formatPaiseToInr(item.totalTaxPaise)}`}
                      </td>
                      <td className="py-3 pl-2 text-right font-semibold text-stone-900">
                        {formatPaiseToInr(item.lineTotalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!pricing.sellerStateConfigured && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Seller dispatch state (<code>SELLER_STATE</code>) is{" "}
                <strong>[Pending client]</strong>. Once configured, CGST + SGST
                (intra-state) vs. IGST (inter-state) splits will finalize automatically.
              </p>
            )}
          </section>
        </div>

        {/* Summary & Confirmations */}
        <aside className="space-y-4">
          <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-stone-950">
              Payment Summary
            </h2>
            <dl className="space-y-2 text-sm text-stone-700">
              <div className="flex justify-between">
                <dt>Total MRP</dt>
                <dd>{formatPaiseToInr(pricing.mrpTotalPaise)}</dd>
              </div>
              {pricing.saleSavingsPaise > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <dt>Sale savings</dt>
                  <dd>−{formatPaiseToInr(pricing.saleSavingsPaise)}</dd>
                </div>
              )}
              {pricing.discountPaise > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <dt>Coupon ({pricing.coupon.code})</dt>
                  <dd>−{formatPaiseToInr(pricing.discountPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>
                  Delivery charge
                  {pricing.deliveryRuleZone ? ` (${pricing.deliveryRuleZone})` : ""}
                </dt>
                <dd>
                  {pricing.deliveryFeePaise === 0
                    ? "Free"
                    : formatPaiseToInr(pricing.deliveryFeePaise)}
                </dd>
              </div>
              <div className="border-t border-stone-200 pt-2 text-xs text-stone-600">
                <div className="flex justify-between">
                  <dt>Taxable value</dt>
                  <dd>{formatPaiseToInr(pricing.taxableTotalPaise)}</dd>
                </div>
                {pricing.taxMode === "intra_state" ? (
                  <>
                    <div className="flex justify-between">
                      <dt>CGST (incl.)</dt>
                      <dd>{formatPaiseToInr(pricing.cgstTotalPaise)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>SGST (incl.)</dt>
                      <dd>{formatPaiseToInr(pricing.sgstTotalPaise)}</dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <dt>
                      {pricing.taxMode === "inter_state"
                        ? "IGST (incl.)"
                        : "Total GST (incl.)"}
                    </dt>
                    <dd>{formatPaiseToInr(pricing.totalTaxPaise)}</dd>
                  </div>
                )}
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-semibold text-stone-950">
                <dt>Total Payable</dt>
                <dd>{formatPaiseToInr(pricing.grandTotalPaise)}</dd>
              </div>
            </dl>

            <label className="flex items-start gap-2.5 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs text-stone-800">
              <input
                type="checkbox"
                checked={isAdultConfirmed}
                onChange={(e) => setIsAdultConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-emerald-800 focus:ring-emerald-700"
              />
              <span>
                I confirm that I am <strong>18 years of age or older</strong> and
                eligible to place this prepaid order.
              </span>
            </label>

            <div className="text-xs leading-relaxed text-stone-600">
              By placing an order, you agree to our{" "}
              <Link href="/terms" className="font-medium text-emerald-800 underline">
                Terms
              </Link>
              ,{" "}
              <Link href="/privacy" className="font-medium text-emerald-800 underline">
                Privacy Policy
              </Link>
              ,{" "}
              <Link href="/shipping" className="font-medium text-emerald-800 underline">
                Shipping Policy
              </Link>
              , and{" "}
              <Link href="/returns" className="font-medium text-emerald-800 underline">
                Return &amp; Refund Policy
              </Link>
              . Questions? Visit our{" "}
              <Link href="/grievance" className="font-medium text-emerald-800 underline">
                Grievance page
              </Link>
              .
            </div>

            <button
              type="button"
              disabled={!canProceed}
              title="Razorpay payment initiation & stock reservation will be wired in Phase 4B"
              className="w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              Proceed to Razorpay Payment (Phase 4B)
            </button>

            <p className="text-center text-[11px] text-stone-500">
              Prepaid only (UPI, Cards, NetBanking) via Razorpay · No Cash on Delivery
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
