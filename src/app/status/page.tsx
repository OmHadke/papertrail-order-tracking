"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, PauseCircle, Search } from "lucide-react";

interface Step {
  key: string;
  label: string;
  state: "completed" | "current" | "paused" | "upcoming";
}

interface CustomerStatus {
  reference: string;
  customerName: string;
  serviceLabel: string;
  stageLabel: string;
  statusMessage: string;
  receivedOn: string;
  expectedBy: string | null;
  isOnHold: boolean;
  steps: Step[];
}

export default function CustomerStatusPage() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<CustomerStatus | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setLoading(true);

    try {
      const res = await fetch("/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not find order.");
      } else {
        setStatus(data);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Track Your PaperTrail Order
            </h1>
            <p className="text-sm text-slate-500">
              Enter your order reference and email address to see your current status.
            </p>
          </div>
          <Link
            href="/"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            Operations →
          </Link>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label htmlFor="ref" className="block text-sm font-medium text-slate-700">
              Order Reference
            </label>
            <input
              id="ref"
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. PT-1001"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. asha.menon@example.com"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {loading ? "Checking..." : "Check Status"}
          </button>
        </form>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {status && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium uppercase text-slate-500">
                  {status.serviceLabel}
                </p>
                <h2 className="text-lg font-bold text-slate-900">
                  Order {status.reference}
                </h2>
                <p className="text-sm text-slate-600">For {status.customerName}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  status.isOnHold
                    ? "bg-amber-100 text-amber-800"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {status.isOnHold ? (
                  <PauseCircle className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {status.stageLabel}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-700">
              {status.statusMessage}
            </p>

            {/* Progress Steps */}
            <div className="space-y-3">
              {status.steps.map((step) => (
                <div key={step.key} className="flex items-center gap-3">
                  {step.state === "completed" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : step.state === "current" ? (
                    <Clock className="h-5 w-5 text-blue-600" />
                  ) : step.state === "paused" ? (
                    <PauseCircle className="h-5 w-5 text-amber-600" />
                  ) : (
                    <div className="h-5 w-5 rounded-full border-2 border-slate-200" />
                  )}
                  <span
                    className={`text-sm ${
                      step.state === "upcoming"
                        ? "text-slate-400"
                        : "font-medium text-slate-900"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span>Received: {status.receivedOn}</span>
              {status.expectedBy && <span>Expected by: {status.expectedBy}</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
