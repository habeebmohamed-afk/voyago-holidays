import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      await supabase.from("packages").upsert(
        {
          slug: body.slug,
          title: body.title,
          location: body.location,
          scope: body.scope,
          cohort: body.cohort,
          theme: body.theme,
          duration: body.duration,
          price_inr: Number(body.priceInr) || 25000,
          summary: body.summary,
          highlights: body.highlights || [],
          itinerary: body.itinerary || [],
          inclusions: body.inclusions || [],
          exclusions: body.exclusions || [],
          gradient: body.gradient || "from-[#1B8A8F] to-[#132352]",
          is_active: true,
        },
        { onConflict: "slug" }
      );
    }
    return NextResponse.json({ saved: true, slug: body.slug });
  } catch {
    return NextResponse.json({ error: "Failed to create package" }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  return POST(request);
}
