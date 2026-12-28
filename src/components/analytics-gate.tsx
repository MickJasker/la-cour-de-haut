"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useIsHydrated } from "@/hooks/use-is-hydrated";

// Under Cache Components, the useSearchParams reads in <Analytics /> and
// <SpeedInsights /> log build noise unless they only ever render client-side
// after hydration — a plain Suspense boundary does not silence it (ADR-0023).
export function AnalyticsGate() {
  const isHydrated = useIsHydrated();
  if (!isHydrated) return null;
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
