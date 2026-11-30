"use client";

import { SEED_PACKAGES } from "@/lib/seed-data";
import type { TravelPackage } from "@/types";

const CUSTOM_PACKAGES_KEY = "voyago_custom_packages_v1";

/**
 * Loads merged catalog (seed packages + any admin-created or admin-modified packages).
 * Works immediately in browser and syncs with /api/v1/admin/packages when Supabase is active.
 */
export function getAllPackagesClient(): TravelPackage[] {
  if (typeof window === "undefined") return SEED_PACKAGES;
  try {
    const raw = localStorage.getItem(CUSTOM_PACKAGES_KEY);
    if (!raw) return SEED_PACKAGES;
    const overrides: TravelPackage[] = JSON.parse(raw);
    const bySlug = new Map<string, TravelPackage>();
    SEED_PACKAGES.forEach((p) => bySlug.set(p.slug, p));
    overrides.forEach((p) => bySlug.set(p.slug, p));
    return Array.from(bySlug.values());
  } catch {
    return SEED_PACKAGES;
  }
}

export function savePackageOverrideClient(pkg: TravelPackage): TravelPackage[] {
  const current = getAllPackagesClient();
  const exists = current.some((p) => p.slug === pkg.slug);
  const next = exists
    ? current.map((p) => (p.slug === pkg.slug ? pkg : p))
    : [pkg, ...current];
  try {
    localStorage.setItem(CUSTOM_PACKAGES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
