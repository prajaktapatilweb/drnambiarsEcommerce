import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Create Account | Dr. Nambiar's",
  description: "Create a verified customer account (18+ only).",
};

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-emerald-950">
            Create an account
          </h1>
          <p className="mt-1.5 text-sm text-stone-600">
            For customers aged 18 years and older in India.
          </p>
        </div>

        <RegisterForm />
      </div>
    </div>
  );
}
