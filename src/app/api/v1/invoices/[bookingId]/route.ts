import { NextRequest, NextResponse } from "next/server";
import { generateGstInvoicePdf } from "@/lib/pdf-invoice";
import type { BookingRecord, PackageScope } from "@/types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  const { bookingId } = await context.params;
  const { searchParams } = new URL(request.url);

  const scope = (searchParams.get("scope") === "International"
    ? "International"
    : "Domestic") as PackageScope;
  const grandTotal = Math.max(1000, Number(searchParams.get("amount") || 30450));
  const baseParam = Number(searchParams.get("base") || 0);
  const discount = Number(searchParams.get("discount") || 0);
  const tcsParam = Number(searchParams.get("tcs") || 0);
  const cgstParam = Number(searchParams.get("cgst") || 0);
  const sgstParam = Number(searchParams.get("sgst") || 0);

  const gstAmount =
    cgstParam + sgstParam > 0
      ? cgstParam + sgstParam
      : Math.round(grandTotal * 0.05);
  const cgstAmount = cgstParam > 0 ? cgstParam : Math.floor(gstAmount / 2);
  const sgstAmount = sgstParam > 0 ? sgstParam : gstAmount - cgstAmount;
  const tcsAmount = tcsParam > 0 ? tcsParam : scope === "International" ? Math.round(grandTotal * 0.05) : 0;
  const baseAmount = baseParam > 0 ? baseParam : grandTotal - gstAmount - tcsAmount + discount;

  const booking: BookingRecord = {
    bookingRef: bookingId,
    customerType: "B2C",
    packageSlug: "voyago-package",
    packageTitle: searchParams.get("title") || "Voyago Holidays Curated Package",
    scope,
    cohort: "Couple-friendly",
    departureDate: searchParams.get("date") || new Date().toISOString().slice(0, 10),
    travelerCount: Number(searchParams.get("pax") || 2),
    travelers: [],
    contactName: searchParams.get("name") || "Voyago Traveler",
    contactEmail: searchParams.get("email") || "traveler@example.com",
    contactPhone: searchParams.get("phone") || "+91 98765 00000",
    baseAmount,
    b2bDiscount: discount,
    cgstAmount,
    sgstAmount,
    gstAmount,
    tcsAmount,
    grandTotal,
    paymentMethod: (searchParams.get("method") as BookingRecord["paymentMethod"]) || "CARD",
    paymentStatus: "PAID",
    bookingStatus: "Confirmed",
    createdAt: new Date().toISOString(),
  };

  const pdfBuffer = generateGstInvoicePdf(booking);

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Voyago-GST-Invoice-${bookingId}.pdf"`,
    },
  });
}
