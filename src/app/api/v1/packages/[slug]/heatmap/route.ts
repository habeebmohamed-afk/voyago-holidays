import { NextRequest, NextResponse } from "next/server";
import { getSeedHeatMapForMonth } from "@/lib/seed-data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Strictly ZERO-PII endpoint returning anonymized daily counts & live Supabase booking increments.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthParam = searchParams.get("month") || defaultMonth;
  const [yStr, mStr] = monthParam.split("-");
  const year = Number(yStr) || now.getFullYear();
  const monthZero = Math.max(0, Math.min(11, (Number(mStr) || now.getMonth() + 1) - 1));

  const liveIncrements: Record<string, number> = {};
  const supabase = createSupabaseAdminClient();

  if (supabase) {
    const startDate = `${year}-${String(monthZero + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(year, monthZero + 1, 0).getDate();
    const endDate = `${year}-${String(monthZero + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    // Aggregate anonymized counts from live bookings for this package & month
    const { data: bookingRows } = await supabase
      .from("bookings")
      .select("departure_date, traveler_count")
      .eq("package_slug", slug)
      .gte("departure_date", startDate)
      .lte("departure_date", endDate);

    if (bookingRows) {
      for (const row of bookingRows) {
        const d = String(row.departure_date).slice(0, 10);
        liveIncrements[d] = (liveIncrements[d] || 0) + (Number(row.traveler_count) || 1);
      }
    }
  }

  const departures = getSeedHeatMapForMonth(slug, year, monthZero, liveIncrements);

  return NextResponse.json(
    {
      packageSlug: slug,
      month: `${year}-${String(monthZero + 1).padStart(2, "0")}`,
      anonymized: true,
      liveIncrements,
      departures,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
