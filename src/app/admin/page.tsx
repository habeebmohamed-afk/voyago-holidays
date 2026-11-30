"use client";

import React, { useEffect, useState } from "react";
import {
  Package,
  CreditCard,
  ShieldCheck,
  PhoneCall,
  Download,
  CheckCircle2,
  XCircle,
  Link2,
  Pencil,
  Plus,
  X,
  Image as ImageIcon,
} from "lucide-react";
import {
  SEED_ADMIN_BOOKINGS,
  SEED_ADMIN_LEADS,
  SEED_ADMIN_VERIFICATIONS,
  SEED_PACKAGES,
} from "@/lib/seed-data";
import {
  getAllPackagesClient,
  savePackageOverrideClient,
} from "@/lib/package-store";
import { formatINR } from "@/lib/tax-calculator";
import { CONTACT_INFO } from "@/lib/feature-flags";
import type {
  BookingRecord,
  CustomizationLead,
  IdVerificationItem,
  MindsetCohort,
  PackageScope,
  TravelPackage,
  TripTheme,
} from "@/types";

type AdminRole = "Super Admin" | "Travel Ops" | "Finance" | "Sales";
type AdminModule = "packages" | "bookings" | "verifications" | "leads";

const EMPTY_DRAFT: TravelPackage = {
  slug: "",
  title: "",
  location: "",
  scope: "Domestic",
  cohort: "Couple-friendly",
  theme: "Sightseeing",
  duration: "3N / 4D",
  priceInr: 25000,
  heatMapSummary: "Open for Any Date",
  bookedPreview: 0,
  summary: "",
  imageUrl: "/assets/packages/coorg-misty-coffee-staycation.jpg",
  gradient: "from-[#1B8A8F] to-[#132352]",
  highlights: ["Handpicked boutique stay", "Dedicated Voyago trip captain"],
  itinerary: [
    {
      day: 1,
      title: "Arrival & Welcome Experience",
      stay: "Boutique Hotel",
      meals: "Dinner",
      transport: "Private AC Transfer",
      activities: ["Check-in and curated evening exploration"],
    },
  ],
  inclusions: ["Boutique accommodation", "Daily breakfast", "All local transfers"],
  exclusions: ["Flights / trains", "5% GST (2.5% CGST + 2.5% SGST)"],
};

export default function AdminPanelPage() {
  const [role, setRole] = useState<AdminRole>("Super Admin");
  const [moduleTab, setModuleTab] = useState<AdminModule>("packages");

  const [bookings, setBookings] = useState<BookingRecord[]>(SEED_ADMIN_BOOKINGS);
  const [verifications, setVerifications] = useState<IdVerificationItem[]>(
    SEED_ADMIN_VERIFICATIONS
  );
  const [leads, setLeads] = useState<CustomizationLead[]>(SEED_ADMIN_LEADS);
  const [packages, setPackages] = useState<TravelPackage[]>(SEED_PACKAGES);

  // Full Add / Edit Package Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMode, setEditingMode] = useState<"add" | "edit">("add");
  const [draft, setDraft] = useState<TravelPackage>(EMPTY_DRAFT);
  const [highlightsText, setHighlightsText] = useState("");
  const [inclusionsText, setInclusionsText] = useState("");
  const [exclusionsText, setExclusionsText] = useState("");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setPackages(getAllPackagesClient());
  }, []);

  const openAddModal = () => {
    setEditingMode("add");
    setDraft({ ...EMPTY_DRAFT });
    setHighlightsText(EMPTY_DRAFT.highlights.join("\n"));
    setInclusionsText(EMPTY_DRAFT.inclusions.join("\n"));
    setExclusionsText(EMPTY_DRAFT.exclusions.join("\n"));
    setEditorOpen(true);
  };

  const openEditModal = (pkg: TravelPackage) => {
    setEditingMode("edit");
    setDraft({ ...pkg });
    setHighlightsText(pkg.highlights.join("\n"));
    setInclusionsText(pkg.inclusions.join("\n"));
    setExclusionsText(pkg.exclusions.join("\n"));
    setEditorOpen(true);
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;

    const finalSlug =
      editingMode === "edit" && draft.slug
        ? draft.slug
        : draft.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") +
          "-" +
          Math.floor(100 + Math.random() * 900);

    const updatedPkg: TravelPackage = {
      ...draft,
      slug: finalSlug,
      priceInr: Math.min(500000, Math.max(10000, Number(draft.priceInr) || 25000)),
      highlights: highlightsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      inclusions: inclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      exclusions: exclusionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const nextList = savePackageOverrideClient(updatedPkg);
    setPackages(nextList);

    // Sync with Supabase via Admin API
    await fetch("/api/v1/admin/packages", {
      method: editingMode === "edit" ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedPkg),
    }).catch(() => {});

    setEditorOpen(false);
    setSaveNotice(
      editingMode === "edit"
        ? `Updated "${updatedPkg.title}" successfully!`
        : `Added new package "${updatedPkg.title}" to catalog!`
    );
    setTimeout(() => setSaveNotice(null), 4000);
  };

  const reconcileNeft = (bookingRef: string) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.bookingRef === bookingRef
          ? { ...b, paymentStatus: "PAID", bookingStatus: "Confirmed" }
          : b
      )
    );
  };

  const reviewVerification = (id: string, nextStatus: "Verified" | "Action Required") => {
    setVerifications((prev) =>
      prev.map((v) => (v.id === id ? { ...v, status: nextStatus } : v))
    );
  };

  const generatePaymentLink = (referenceCode: string, split: string) => {
    const url = `https://rzp.io/i/voyago-${referenceCode.toLowerCase()}`;
    setLeads((prev) =>
      prev.map((l) =>
        l.referenceCode === referenceCode
          ? { ...l, status: "Payment Link Sent", paymentLinkUrl: url, milestoneSplit: split }
          : l
      )
    );
  };

  const exportGstCsv = () => {
    const header =
      "BookingRef,SupplierGSTIN,CustomerType,Package,Scope,BuyerGSTIN,PAN,BaseINR,CGST_2.5%,SGST_2.5%,TotalGST_5%,TCS_INR,GrandTotal,Status\n";
    const rows = bookings
      .map(
        (b) =>
          `${b.bookingRef},${CONTACT_INFO.companyGstin},${b.customerType},"${b.packageTitle}",${b.scope},${b.gstin || ""},${b.panNumber || ""},${b.baseAmount},${b.cgstAmount},${b.sgstAmount},${b.gstAmount},${b.tcsAmount},${b.grandTotal},"${b.bookingStatus}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voyago-cgst-sgst-tcs-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header + RBAC Switcher */}
      <div className="rounded-3xl bg-navy p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-warm">
            Voyago Holidays Internal Ops • GSTIN: {CONTACT_INFO.companyGstin}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-extrabold">
            Custom Internal Admin Panel
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/75">Active RBAC Role:</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white border border-white/20"
          >
            <option className="text-navy">Super Admin</option>
            <option className="text-navy">Travel Ops</option>
            <option className="text-navy">Finance</option>
            <option className="text-navy">Sales</option>
          </select>
        </div>
      </div>

      {/* 4 Launch-Essential Module Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: "packages", label: "1. Package & Departure CMS", icon: Package },
          { id: "bookings", label: "2. Bookings & CGST/SGST", icon: CreditCard },
          { id: "verifications", label: "3. Cohort ID & B2B KYC", icon: ShieldCheck },
          { id: "leads", label: "4. Customization Leads & Links", icon: PhoneCall },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setModuleTab(tab.id as AdminModule)}
            className={`flex items-center gap-2 rounded-2xl border p-3.5 text-left text-xs font-bold transition ${
              moduleTab === tab.id
                ? "bg-teal-brand text-white border-teal-brand shadow-sm"
                : "bg-white text-navy border-gray-200 hover:border-navy"
            }`}
          >
            <tab.icon className="h-4 w-4 shrink-0" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {saveNotice && (
        <div className="rounded-xl bg-teal-light border border-teal-brand/30 px-4 py-3 text-xs font-bold text-teal-brand flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          {saveNotice}
        </div>
      )}

      {/* MODULE 1: Full Package CMS (Add New + Edit Existing) */}
      {moduleTab === "packages" && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-navy">
                Package, Image &amp; Pricing CMS ({packages.length} packages)
              </h2>
              <p className="text-xs text-gray-500">
                Add new packages or modify any existing package&apos;s title, price, cohort, cover
                photo, or inclusions—changes reflect immediately on the storefront.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-coral px-4 py-2.5 text-xs font-bold text-white hover:bg-coral-hover shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Add New Package
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-surface text-navy">
                  <th className="p-3">Cover</th>
                  <th className="p-3">Title &amp; Location</th>
                  <th className="p-3">Scope</th>
                  <th className="p-3">Cohort &amp; Theme</th>
                  <th className="p-3">Duration</th>
                  <th className="p-3">Price (INR)</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {packages.map((p) => (
                  <tr key={p.slug} className="hover:bg-surface/40">
                    <td className="p-3">
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        className="h-11 w-18 rounded-lg object-cover border border-gray-200"
                      />
                    </td>
                    <td className="p-3">
                      <p className="font-bold text-navy">{p.title}</p>
                      <p className="text-[11px] text-gray-500">{p.location}</p>
                    </td>
                    <td className="p-3">{p.scope}</td>
                    <td className="p-3">
                      <span className="font-semibold text-teal-brand">{p.cohort}</span> • {p.theme}
                    </td>
                    <td className="p-3">{p.duration}</td>
                    <td className="p-3 font-bold tabular-nums">{formatINR(p.priceInr)}</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-[11px] font-bold text-white hover:bg-teal-brand transition"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE 2: Bookings & B2B Financial Ops */}
      {moduleTab === "bookings" && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-heading text-lg font-bold text-navy">
              Bookings &amp; Indian CGST / SGST / TCS Ledger
            </h2>
            <button
              onClick={exportGstCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:bg-teal-brand"
            >
              <Download className="h-3.5 w-3.5" />
              Export CGST/SGST &amp; TCS CSV (Zoho Books / Tally)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-surface text-navy">
                  <th className="p-3">Ref</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Customer / GSTIN / PAN</th>
                  <th className="p-3">Package</th>
                  <th className="p-3">CGST + SGST</th>
                  <th className="p-3">Total (INR)</th>
                  <th className="p-3">Finance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {bookings.map((b) => (
                  <tr key={b.bookingRef}>
                    <td className="p-3 font-bold text-navy">{b.bookingRef}</td>
                    <td className="p-3">
                      <span className="rounded bg-surface px-2 py-0.5 font-bold">{b.customerType}</span>
                    </td>
                    <td className="p-3">
                      <p className="font-semibold text-navy">{b.contactName}</p>
                      <p className="text-[11px] text-gray-500">
                        {b.gstin ? `GSTIN: ${b.gstin}` : b.panNumber ? `PAN: ${b.panNumber}` : b.contactEmail}
                      </p>
                    </td>
                    <td className="p-3">{b.packageTitle}</td>
                    <td className="p-3 tabular-nums text-[11px]">
                      CGST {formatINR(b.cgstAmount)} + SGST {formatINR(b.sgstAmount)}
                    </td>
                    <td className="p-3 font-bold tabular-nums">{formatINR(b.grandTotal)}</td>
                    <td className="p-3">
                      {b.paymentStatus === "PENDING_NEFT" ? (
                        <button
                          onClick={() => reconcileNeft(b.bookingRef)}
                          className="rounded-lg bg-coral px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          Mark NEFT Settled &amp; Issue GST
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-semibold">Reconciled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE 3: Cohort Safety & Corporate KYC Queue */}
      {moduleTab === "verifications" && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-heading text-lg font-bold text-navy">
            Cohort Safety ID Queue (24-Hour SLA) &amp; B2B KYC
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-surface text-navy">
                  <th className="p-3">Booking Ref</th>
                  <th className="p-3">Traveler</th>
                  <th className="p-3">Cohort</th>
                  <th className="p-3">Document</th>
                  <th className="p-3">SLA Remaining</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Ops Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {verifications.map((v) => (
                  <tr key={v.id}>
                    <td className="p-3 font-bold text-navy">{v.bookingRef}</td>
                    <td className="p-3 font-semibold">{v.travelerName}</td>
                    <td className="p-3">{v.cohort}</td>
                    <td className="p-3">
                      {v.docType} ({v.docReference})
                    </td>
                    <td className="p-3 font-bold text-coral">{v.slaHoursLeft} hrs left</td>
                    <td className="p-3 font-semibold">{v.status}</td>
                    <td className="p-3 flex gap-2">
                      <button
                        onClick={() => reviewVerification(v.id, "Verified")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Approve
                      </button>
                      <button
                        onClick={() => reviewVerification(v.id, "Action Required")}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <XCircle className="h-3 w-3" />
                        Reject &amp; Refund
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODULE 4: Customization Leads & Payment Link Generator */}
      {moduleTab === "leads" && (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-heading text-lg font-bold text-navy">
            Customization Leads (&lt; 2 Hr Callback SLA) &amp; Custom Payment Links
          </h2>
          <div className="space-y-3">
            {leads.map((l) => (
              <div
                key={l.referenceCode}
                className="rounded-xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-bold text-navy">{l.referenceCode}</span>
                    <span className="rounded bg-teal-light px-2 py-0.5 text-[11px] font-bold text-teal-brand">
                      {l.travelerType}
                    </span>
                    <span className="rounded bg-coral-light px-2 py-0.5 text-[11px] font-bold text-coral">
                      SLA: {l.slaMinutesLeft} mins left
                    </span>
                    <span className="text-xs font-semibold text-gray-500">Status: {l.status}</span>
                  </div>
                  <p className="text-xs font-semibold text-navy">
                    {l.fullName} {l.companyName ? `(${l.companyName})` : ""} • {l.phone} • {l.email}
                  </p>
                  <p className="text-xs text-gray-600">
                    <strong>{l.destinations}</strong> • {l.travelerCount} Pax • {l.budgetRange} • {l.travelDates}
                  </p>
                  {l.paymentLinkUrl && (
                    <p className="text-xs font-semibold text-emerald-700">
                      Payment Link ({l.milestoneSplit}): {l.paymentLinkUrl}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => generatePaymentLink(l.referenceCode, "30% Advance / 70% Balance")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-bold text-white hover:bg-coral transition"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Generate 30%/70% Milestone Link
                  </button>
                  <button
                    onClick={() => generatePaymentLink(l.referenceCode, "100% Full Payment")}
                    className="rounded-xl border border-gray-300 px-3 py-2 text-xs font-bold text-navy hover:bg-surface"
                  >
                    Full Link
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Package Add / Modify Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-navy"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="font-heading text-xl font-extrabold text-navy">
              {editingMode === "edit" ? "Modify Existing Package" : "Add New Holiday Package"}
            </h2>

            <form onSubmit={handleSavePackage} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-navy mb-1">Package Title *</label>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-navy mb-1">Scope</label>
                  <select
                    value={draft.scope}
                    onChange={(e) => setDraft({ ...draft, scope: e.target.value as PackageScope })}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2"
                  >
                    <option value="Domestic">Domestic</option>
                    <option value="International">International</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Mindset Cohort</label>
                  <select
                    value={draft.cohort}
                    onChange={(e) => setDraft({ ...draft, cohort: e.target.value as MindsetCohort })}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2"
                  >
                    <option>Girls-only</option>
                    <option>Boys-only</option>
                    <option>Couple-friendly</option>
                    <option>Family-friendly</option>
                    <option>Bachelors-friendly</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Theme</label>
                  <select
                    value={draft.theme}
                    onChange={(e) => setDraft({ ...draft, theme: e.target.value as TripTheme })}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2"
                  >
                    <option>Staycation</option>
                    <option>Adventurous</option>
                    <option>Religious</option>
                    <option>Sightseeing</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Duration *</label>
                  <input
                    type="text"
                    required
                    value={draft.duration}
                    onChange={(e) => setDraft({ ...draft, duration: e.target.value })}
                    placeholder="4N / 5D"
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-navy mb-1">
                    Price per Traveler (₹10,000 – ₹5,00,000) *
                  </label>
                  <input
                    type="number"
                    min={10000}
                    max={500000}
                    required
                    value={draft.priceInr}
                    onChange={(e) => setDraft({ ...draft, priceInr: Number(e.target.value) })}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">
                    Cover Image URL or Upload New Image
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draft.imageUrl}
                      onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                      className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-xs"
                    />
                    <label className="inline-flex items-center gap-1 rounded-xl bg-teal-light px-3 py-2 text-xs font-bold text-teal-brand cursor-pointer hover:bg-teal-brand hover:text-white transition">
                      <ImageIcon className="h-3.5 w-3.5" />
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {draft.imageUrl && (
                <img
                  src={draft.imageUrl}
                  alt="Cover preview"
                  className="h-32 w-full rounded-xl object-cover border border-gray-200"
                />
              )}

              <div>
                <label className="block font-bold text-navy mb-1">Short Summary *</label>
                <textarea
                  rows={2}
                  required
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-navy mb-1">Highlights (1 per line)</label>
                  <textarea
                    rows={4}
                    value={highlightsText}
                    onChange={(e) => setHighlightsText(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Inclusions (1 per line)</label>
                  <textarea
                    rows={4}
                    value={inclusionsText}
                    onChange={(e) => setInclusionsText(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-navy mb-1">Exclusions (1 per line)</label>
                  <textarea
                    rows={4}
                    value={exclusionsText}
                    onChange={(e) => setExclusionsText(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-xl border border-gray-300 px-4 py-2.5 text-xs font-bold text-navy"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-coral px-5 py-2.5 text-xs font-bold text-white hover:bg-coral-hover"
                >
                  {editingMode === "edit" ? "Save Package Changes" : "Publish New Package"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
