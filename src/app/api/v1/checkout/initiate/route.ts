import { NextRequest, NextResponse } from "next/server";
import { SEED_PACKAGES } from "@/lib/seed-data";
import {
  calculatePriceBreakdown,
  isValidPAN,
  UPI_TRANSACTION_CAP_INR,
} from "@/lib/tax-calculator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BookingRecord, MindsetCohort, PackageScope } from "@/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const seedPkg = SEED_PACKAGES.find((p) => p.slug === body.packageSlug);
    const unitPriceInr = Number(body.unitPriceInr) || seedPkg?.priceInr || 25000;
    const scope: PackageScope =
      body.scope === "International" || seedPkg?.scope === "International"
        ? "International"
        : "Domestic";
    const cohort: MindsetCohort =
      body.cohort || seedPkg?.cohort || "Couple-friendly";
    const packageTitle = body.packageTitle || seedPkg?.title || "Voyago Curated Package";

    const customerType: "B2C" | "B2B" = body.customerType === "B2B" ? "B2B" : "B2C";
    const pax = Math.max(1, Number(body.travelerCount) || 1);
    const pricing = calculatePriceBreakdown(unitPriceInr, pax, scope, customerType);

    if (scope === "International" && (!body.panNumber || !isValidPAN(body.panNumber))) {
      return NextResponse.json(
        { error: "Valid 10-character PAN is required for International TCS (Form 27D)." },
        { status: 400 }
      );
    }

    if (body.paymentMethod === "UPI" && pricing.grandTotal > UPI_TRANSACTION_CAP_INR) {
      return NextResponse.json(
        { error: "UPI is capped at ₹1,00,000 per transaction." },
        { status: 400 }
      );
    }

    const bookingRef = `VH-2027-${Math.floor(1000 + Math.random() * 9000)}`;
    const isNeft = body.paymentMethod === "NEFT_RTGS";
    const isCallback = body.paymentMethod === "CALLBACK_FALLBACK";
    const isGenderRestricted = cohort === "Girls-only" || cohort === "Boys-only";
    const departureDate = body.departureDate || new Date().toISOString().slice(0, 10);

    const booking: BookingRecord = {
      bookingRef,
      customerType,
      packageSlug: body.packageSlug || "custom-package",
      packageTitle,
      scope,
      cohort,
      departureDate,
      travelerCount: pax,
      travelers: [{ name: body.contactName, age: 28, gender: "Other" }],
      contactName: body.contactName,
      contactEmail: body.contactEmail,
      contactPhone: body.contactPhone,
      companyName: body.companyName,
      gstin: body.gstin,
      panNumber: body.panNumber,
      baseAmount: pricing.baseAmount,
      b2bDiscount: pricing.b2bDiscount,
      cgstAmount: pricing.cgstAmount,
      sgstAmount: pricing.sgstAmount,
      gstAmount: pricing.gstAmount,
      tcsAmount: pricing.tcsAmount,
      grandTotal: pricing.grandTotal,
      paymentMethod: body.paymentMethod,
      paymentStatus: isNeft || isCallback ? "PENDING_NEFT" : "PAID",
      bookingStatus: isNeft || isCallback
        ? "Reserved — Pending Bank Settlement"
        : isGenderRestricted
          ? "ID Verification Pending"
          : "Confirmed",
      createdAt: new Date().toISOString(),
    };

    const supabase = createSupabaseAdminClient();
    if (supabase) {
      await supabase.from("bookings").insert({
        booking_ref: booking.bookingRef,
        customer_type: booking.customerType,
        package_slug: booking.packageSlug,
        package_title: booking.packageTitle,
        scope: booking.scope,
        cohort: booking.cohort,
        departure_date: booking.departureDate,
        traveler_count: booking.travelerCount,
        travelers: booking.travelers,
        contact_name: booking.contactName,
        contact_email: booking.contactEmail,
        contact_phone: booking.contactPhone,
        company_name: booking.companyName || null,
        gstin: booking.gstin || null,
        pan_number: booking.panNumber || null,
        base_amount: booking.baseAmount,
        b2b_discount: booking.b2bDiscount,
        gst_amount: booking.gstAmount,
        tcs_amount: booking.tcsAmount,
        grand_total: booking.grandTotal,
        payment_method: booking.paymentMethod,
        payment_status: booking.paymentStatus,
        booking_status: booking.bookingStatus,
      });

      // Automatically update departures table for Heat Map transparency
      const { data: existingDep } = await supabase
        .from("departures")
        .select("id, booked_seats")
        .eq("package_slug", booking.packageSlug)
        .eq("departure_date", booking.departureDate)
        .maybeSingle();

      if (existingDep) {
        await supabase
          .from("departures")
          .update({ booked_seats: (existingDep.booked_seats || 0) + pax })
          .eq("id", existingDep.id);
      } else {
        await supabase.from("departures").insert({
          package_slug: booking.packageSlug,
          departure_date: booking.departureDate,
          total_seats: scope === "International" ? 24 : 30,
          booked_seats: pax,
        });
      }
    }

    return NextResponse.json({
      gateway: process.env.PAYMENT_GATEWAY_PROVIDER || "razorpay-sandbox",
      orderId: `order_sandbox_${bookingRef}`,
      booking,
    });
  } catch {
    return NextResponse.json({ error: "Unable to initiate checkout" }, { status: 500 });
  }
}
