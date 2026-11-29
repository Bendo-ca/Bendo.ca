"use client";

import { useEffect, useRef, useState } from "react";
import type * as LeafletNamespace from "leaflet";
import "leaflet/dist/leaflet.css";

export function RentalIntelligenceMap() {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletNamespace.Map | null>(null);
  const [state, setState] = useState("Loading verified Bendo activity…");

  useEffect(() => {
    let alive = true;
    Promise.all([import("leaflet"), fetch("/api/rental-intelligence/neighbourhoods").then((response) => response.json())])
      .then(([module, payload]) => {
        if (!alive || !node.current) return;
        const L: any = module.default ?? module;
        const instance = L.map(node.current, { scrollWheelZoom: false }).setView([45.53, -73.62], 10);
        L.tileLayer(process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION || "© OpenStreetMap contributors" }).addTo(instance);
        const data = payload.data;
        if (!data?.features?.length) {
          setState("No neighbourhood boundaries have been imported yet.");
          map.current = instance;
          return;
        }
        L.geoJSON(data, {
          style: (feature: any) => ({ color: "#1a8fe3", weight: 1, fillColor: feature.properties.medianAskingRent ? "#5aaeea" : "#b8d8ee", fillOpacity: 0.62 }),
          onEachFeature: (feature: any, layer: any) => {
            const properties = feature.properties;
            const live = properties.medianAskingRent ? `$${properties.medianAskingRent} median asking rent<br/><small>Bendo live listing signal · Data period: ${new Date(properties.bendoDataPeriod).toLocaleDateString()}</small>` : "No publishable Bendo live listing signal";
            const baseline = properties.cmhcMarketBaseline ? `<br/><br/>$${properties.cmhcMarketBaseline.medianAskingRent} median asking rent<br/><small>CMHC market baseline · Data period: ${new Date(properties.cmhcMarketBaseline.periodEnd).getFullYear()}</small>` : "";
            layer.bindTooltip(`<strong>${properties.name}</strong><br/>${live}${baseline}`);
          },
        }).addTo(instance);
        setState("");
        map.current = instance;
      })
      .catch(() => setState("The neighbourhood map is temporarily unavailable."));
    return () => { alive = false; map.current?.remove(); map.current = null; };
  }, []);

  return <div className="relative h-[520px] overflow-hidden rounded-2xl border bg-slate-100"><div ref={node} className="size-full" />{state && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-slate-600">{state}</div>}</div>;
}
