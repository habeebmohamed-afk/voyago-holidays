"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, FileDown, Star, Clock } from "lucide-react";
import { formatINR } from "@/lib/tax-calculator";
import { CONTACT_INFO } from "@/lib/feature-flags";
import { trackEvent } from "@/lib/analytics";

function BookingConfirmedContent() {
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") || "VH-2027-9001";
  const title = searchParams.get("title") || "Curated Holiday Package";
  const date = searchParams.get("date") || "2027-03-14";
  const total = Number(searchParams.get("total") || 30450);
  const base = Number(searchParams.get("base") || 29000);
  const discount = Number(searchParams.get("discount") || 0);
  const cgst = Number(searchParams.get("cgst") || Math.floor(Math.round((base - discount) * 0.05) / 2));
  const sgst = Number(searchParams.get("sgst") || Math.round((base - discount) * 0.05) - cgst);
  const tcs = Number(searchParams.get("tcs") || 0);
  const pax = Number(searchParams.get("pax") || 2);
  const status = searchParams.get("status") || "Confirmed";
  const method = searchParams.get("method") || "CARD";
  const name = searchParams.get("name") || "Traveler";
  const email = searchParams.get("email") || "traveler@example.com";
  const phone = searchParams.get("phone") || "+91 98765 00000";
  const scope = searchParams.get("scope") || "Domestic";

  const [easeRating, setEaseRating] = useState<number>(5);
  const [heatmapUseful, setHeatmapUseful] = useState<
    "Yes, very helpful" | "Somewhat" | "Didn't use it"
  >("Yes, very helpful");
  const [surveySubmitted, setSurveySubmitted] = useState(false);

  const isPendingNeft = method === "NEFT_RTGS" || status.includes("Pending Bank");

  const invoiceUrl = `/api/v1/invoices/${encodeURIComponent(ref)}?${new URLSearchParams({
    title,
    date,
    amount: String(total),
    base: String(base),
    discount: String(discount),
    cgst: String(cgst),
    sgst: String(sgst),
    tcs: String(tcs),
    pax: String(pax),
    name,
    email,
    phone,
    scope,
    method,
  }).toString()}`;

  const handleSurvey = (e: React.FormEvent) => {
    e.preventDefault();
    trackEvent("post_checkout_survey_submitted", {
      ease_rating: easeRating,
      heatmap_useful: heatmapUseful,
    });
    setSurveySubmitted(true);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="rounded-3xl border border-gray-200 bg-white p-8 shadow-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-light text-teal-brand">
          {isPendingNeft ? <Clock className="h-8 w-8" /> : <CheckCircle2 className="h-8 w-8" />}
        </div>

        <span className="mt-4 inline-block rounded-full bg-surface px-3 py-1 text-xs font-bold text-navy">
          {status}
        </span>

        <h1 className="mt-2 font-heading text-2xl font-extrabold text-navy">
          {isPendingNeft
            ? "Seats Reserved — Pending NEFT Settlement"
            : "Booking Confirmed! Heat Map Updated Live."}
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          Booking Reference: <strong className="text-coral">{ref}</strong> • Travel Date:{" "}
          <strong>{date}</strong>
        </p>

        <div className="mt-5 rounded-2xl bg-surface p-4 text-left text-xs sm:text-sm space-y-1.5">
          <p><strong>Package:</strong> {title} ({pax} Pax)</p>
          <p><strong>Primary Traveler:</strong> {name}</p>
          <p>
            <strong>Supplier GSTIN:</strong>{" "}
            <span className="font-mono">{CONTACT_INFO.companyGstin}</span> (SAC {CONTACT_INFO.sacCode})
          </p>
          <div className="border-t border-gray-200 pt-2 mt-2 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Base Package Fare:</span>
              <span className="font-semibold tabular-nums">{formatINR(base)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>B2B Discount:</span>
                <span className="font-semibold tabular-nums">-{formatINR(discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>CGST (2.5%):</span>
              <span className="font-semibold tabular-nums">{formatINR(cgst)}</span>
            </div>
            <div className="flex justify-between">
              <span>SGST (2.5% — Tamil Nadu):</span>
              <span className="font-semibold tabular-nums">{formatINR(sgst)}</span>
            </div>
            {tcs > 0 && (
              <div className="flex justify-between">
                <span>Overseas Tour TCS (5%):</span>
                <span className="font-semibold tabular-nums">{formatINR(tcs)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-300 pt-1.5 font-extrabold text-navy text-sm">
              <span>Grand Total ({method}):</span>
              <span className="tabular-nums">{formatINR(total)}</span>
            </div>
          </div>
          {isPendingNeft && (
            <p className="pt-2 text-xs text-amber-800 font-medium">
              NEFT Virtual Account: VOYAGO-B2B-{ref.slice(-4)} • IFSC: HDFC0000001 (Demo). Your
              automated GSTIN invoice activates upon bank webhook reconciliation.
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={invoiceUrl}
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white hover:bg-coral transition"
          >
            <FileDown className="h-4 w-4" />
            Download Indian GST Bill (CGST + SGST PDF)
          </a>
          <Link
            href="/account"
            className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-bold text-navy hover:bg-surface"
          >
            Go to My Account
          </Link>
        </div>
      </div>

      {/* Embedded Post-Checkout Micro-Survey */}
      <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
        {surveySubmitted ? (
          <p className="text-center text-sm font-bold text-teal-brand">
            Thank you for your feedback! It helps us improve Voyago Holidays for fellow travelers.
          </p>
        ) : (
          <form onSubmit={handleSurvey} className="space-y-4">
            <h2 className="font-heading text-base font-bold text-navy">
              Quick 10-Second Feedback
            </h2>
            <div>
              <p className="text-xs font-semibold text-gray-600 mb-2">
                1. How smooth was your checkout experience?
              </p>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEaseRating(n)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 ${
                      easeRating >= n
                        ? "border-amber-warm bg-amber-50 text-navy"
                        : "border-gray-200 text-gray-400"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${easeRating >= n ? "fill-amber-warm text-amber-warm" : ""}`} />
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-600 mb-2">
                2. Did the Booking Heat Map help you pick your travel dates?
              </p>
              <div className="flex flex-wrap gap-2">
                {(["Yes, very helpful", "Somewhat", "Didn't use it"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setHeatmapUseful(opt)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${
                      heatmapUseful === opt
                        ? "bg-teal-brand text-white border-teal-brand"
                        : "bg-surface text-navy border-gray-200"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-teal-brand"
            >
              Submit Feedback
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function BookingConfirmedPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-gray-500">Loading confirmation...</div>}>
      <BookingConfirmedContent />
    </Suspense>
  );
}
