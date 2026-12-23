"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RentalIntelligenceMap } from "@/components/marketing/RentalIntelligenceMap";

import { useLocalizationContext } from "@/components/providers/LocalizationProvider";
export default function MarketIntelligencePage() {
  const { t } = useLocalizationContext();
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => { fetch("/api/rental-intelligence/status").then((r) => r.json()).then((payload) => setEnabled(payload?.data?.enabled === true)).catch(() => setEnabled(false)); }, []);
  useEffect(() => { if (enabled === false) router.replace("/dashboard"); }, [enabled, router]);
  if (enabled !== true) return null;
  return <div className="space-y-6"><div><p className="text-sm font-semibold uppercase tracking-[.14em] text-primary">{t("pages.dash.marketIntelligence.portfolioIntelligence")}</p><h1 className="mt-2 text-3xl font-bold tracking-tight">{t("pages.dash.marketIntelligence.rentalIntelligence")}</h1><p className="mt-2 max-w-3xl text-muted-foreground">{t("pages.dash.marketIntelligence.separateBendoLiveListingSignals")}</p></div><RentalIntelligenceMap /></div>;
}
