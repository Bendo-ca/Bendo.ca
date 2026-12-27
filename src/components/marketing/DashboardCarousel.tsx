"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

export function DashboardCarousel({ dashboard, fr }: { dashboard: string; fr: boolean }) {
  const slides = [
    [dashboard, fr ? "Tableau de bord Bendo" : "Bendo dashboard"],
    ["/landing/properties.png", fr ? "Propriétés" : "Properties"],
    ["/landing/leases.png", fr ? "Baux" : "Leases"],
    ["/landing/invoices.png", fr ? "Factures" : "Invoices"],
    ["/landing/financial-performance.png", fr ? "Performance financière" : "Financial performance"],
    ["/landing/maintenance-requests.png", fr ? "Demandes d’entretien" : "Maintenance requests"],
    ["/landing/inspections.png", "Inspections"],
    ["/landing/live-chats.png", fr ? "Clavardage en direct" : "Live chats"],
  ];
  const [active, setActive] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const move = (step: number) => setActive(i => (i + step + slides.length) % slides.length);
  const arrow = "grid size-11 cursor-pointer place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600";

  return (
    <section
      aria-label={fr ? "Aperçus de Bendo" : "Bendo previews"}
      className="mx-auto mt-12 w-full max-w-[1100px] sm:mt-16"
      onKeyDown={event => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div
        className="relative aspect-[1614/766] touch-pan-y touch-pinch-zoom cursor-grab overflow-hidden rounded-2xl bg-white shadow-[0_20px_70px_rgba(35,83,160,0.14)] select-none active:cursor-grabbing"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerCancel={() => { start.current = null; }}
        onPointerUp={event => {
          if (!event.isPrimary || !start.current) return;
          const dx = event.clientX - start.current.x;
          const dy = event.clientY - start.current.y;
          start.current = null;
          if (Math.abs(dx) > Math.max(35, Math.abs(dy))) move(dx < 0 ? 1 : -1);
        }}
      >
        {slides.map(([src, title], i) => (
          <Image
            key={i}
            src={src}
            alt={title}
            aria-hidden={i !== active}
            fill
            preload={i === 0}
            draggable={false}
            sizes="(min-width: 1148px) 1100px, calc(100vw - 48px)"
            className={`pointer-events-none object-contain transition-opacity duration-500 ease-in-out motion-reduce:transition-none ${i === active ? "opacity-100" : "opacity-0"}`}
          />
        ))}
      </div>
      <div className="relative mt-5 flex items-center justify-center gap-2 sm:gap-5">
        <button type="button" className={arrow} onClick={() => move(-1)} aria-label={fr ? "Aperçu précédent" : "Previous preview"}><ChevronLeft size={18} /></button>
        <div className="flex">
          {slides.map(([, title], i) => (
            <button key={title} type="button" aria-label={title} aria-current={active === i ? "true" : undefined} onClick={() => setActive(i)} className="grid h-11 w-5 cursor-pointer place-items-center sm:w-6">
              <span className={`h-2 rounded-full ${active === i ? "w-4 bg-blue-600" : "w-2 bg-slate-300"}`} />
            </button>
          ))}
        </div>
        <button type="button" className={arrow} onClick={() => move(1)} aria-label={fr ? "Aperçu suivant" : "Next preview"}><ChevronRight size={18} /></button>
        <span className="sr-only" aria-live="polite">{slides[active][1]} ({active + 1}/{slides.length})</span>
      </div>
    </section>
  );
}
