"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  ChartNoAxesCombined,
  ChevronRight,
  MessagesSquare,
  Wrench,
  X,
  ZoomIn,
} from "lucide-react";

export function Core({ fr }: { fr: boolean }) {
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    if (!hovering) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHovering(false);
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [hovering]);
  const groups = [
    {
      icon: Building2,
      title: fr ? "Gestion du portefeuille" : "Portfolio management",
      modules: fr
        ? "Immeubles, baux et documents"
        : "Properties, leases and documents",
      image: "properties",
      caption: fr
        ? "Consultez les disponibilités de chaque immeuble."
        : "See which properties have units available.",
    },
    {
      icon: ChartNoAxesCombined,
      title: fr ? "Finances" : "Financial management",
      modules: fr
        ? "Comptabilité, paiements et analyses"
        : "Accounting, payments and analytics",
      image: "financial-performance",
      caption: fr
        ? "Comparez les revenus et les charges du portefeuille."
        : "Compare income and expenses across your portfolio.",
    },
    {
      icon: Wrench,
      title: fr ? "Opérations" : "Property operations",
      modules: fr
        ? "Entretien, inspections et fournisseurs"
        : "Maintenance, inspections and vendors",
      image: "maintenance-requests",
      caption: fr
        ? "Suivez les demandes d’entretien jusqu’à leur résolution."
        : "Track maintenance requests from intake to resolution.",
    },
    {
      icon: MessagesSquare,
      title: fr ? "Collaboration" : "Team collaboration",
      modules: fr
        ? "Communication, automatisation et intégrations"
        : "Communication, automation and integrations",
      image: "live-chats",
      caption: fr
        ? "Retrouvez les échanges avec vos locataires."
        : "Keep tenant conversations in one place.",
    },
  ];
  const current = groups[selected];

  return (
    <section
      id="features"
      aria-labelledby="core-title"
      className="mx-auto max-w-[1160px] px-6 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-semibold text-blue-600">Bendo Core</p>
        <h2
          id="core-title"
          className="mt-3 text-4xl font-semibold leading-[1.08] tracking-tight text-balance sm:text-5xl"
        >
          {fr
            ? "Tout pour gérer votre portefeuille."
            : "Everything you need to manage your portfolio."}
        </h2>
        <p className="mt-5 text-lg text-slate-600">
          {fr
            ? "Une plateforme qui relie vos opérations immobilières."
            : "One connected platform for real estate operations."}
        </p>
      </div>
      <div className="mt-10 grid items-center gap-6 lg:mt-14 lg:grid-cols-[2fr_3fr] lg:gap-12">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {groups.map(({ icon: Icon, title, modules }, index) => (
            <button
              key={title}
              type="button"
              aria-pressed={selected === index}
              aria-controls="core-preview"
              onClick={() => setSelected(index)}
              className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-transparent px-3 py-4 text-left transition-colors hover:bg-slate-50 focus-visible:outline-blue-600 aria-pressed:border-blue-100 aria-pressed:bg-blue-50 lg:gap-4 lg:px-4 lg:py-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 group-aria-pressed:bg-blue-600 group-aria-pressed:text-white">
                <Icon size={21} strokeWidth={1.8} aria-hidden />
              </span>
              <span>
                <span className="block font-semibold tracking-tight group-aria-pressed:text-blue-700 lg:text-lg">
                  {title}
                </span>
                <span className="mt-1 block text-sm leading-5 text-slate-600">
                  {modules}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                size={18}
                className="ml-auto shrink-0 text-slate-400 group-aria-pressed:text-blue-600"
              />
            </button>
          ))}
        </div>
        <figure
          id="core-preview"
          aria-live="polite"
          className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#075ad8] via-[#087fed] to-[#45bbff] px-4 py-6 sm:p-9"
        >
          <div
            aria-hidden
            className="absolute -right-1/4 -bottom-1/2 -z-10 aspect-square w-full rounded-full border border-white/20 shadow-[0_0_0_52px_#ffffff0d,0_0_0_110px_#ffffff0d,0_0_0_180px_#ffffff0d]"
          />
          <figcaption className="mb-6 max-w-md text-xl font-semibold leading-tight tracking-tight text-balance text-white sm:text-2xl">
            {current.caption}
          </figcaption>
          <button
            type="button"
            aria-label={
              (fr ? "Agrandir : " : "Enlarge preview: ") + current.title
            }
            aria-haspopup="dialog"
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHovering(true);
            }}
            onPointerLeave={() => setHovering(false)}
            onClick={() => {
              setHovering(false);
              dialog.current?.showModal();
            }}
            className="relative block aspect-[1610/835] w-full cursor-zoom-in overflow-hidden rounded-xl bg-white shadow-[0_16px_40px_#00327455] ring-4 ring-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            {groups.map(({ image, title }, index) => (
              <Image
                key={image}
                src={`/landing/${image}.png`}
                alt={fr ? "Aperçu · " + title : title + " preview"}
                aria-hidden={index !== selected}
                fill
                sizes="(min-width:1024px) 570px, 90vw"
                className={`object-contain transition-opacity duration-300 motion-reduce:transition-none ${selected === index ? "opacity-100" : "opacity-0"}`}
              />
            ))}
            <span className="absolute right-2 bottom-2 rounded-full bg-blue-600 p-2 text-white shadow-md">
              <ZoomIn size={18} aria-hidden />
            </span>
          </button>
        </figure>
      </div>
      {hovering && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 opacity-100 transition-opacity delay-200 duration-200 starting:opacity-0 motion-reduce:transition-none"
        >
          <Image
            src={`/landing/${current.image}.png`}
            alt=""
            width={1610}
            height={835}
            unoptimized
            className="max-h-[85dvh] w-[94vw] max-w-[1610px] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
      <dialog
        ref={dialog}
        onClose={() => setHovering(false)}
        aria-label={current.title}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        className="fixed inset-0 m-auto w-[96vw] max-w-[1610px] overflow-visible bg-transparent backdrop:bg-slate-950/70"
      >
        <button
          type="button"
          aria-label={fr ? "Fermer" : "Close preview"}
          onClick={() => dialog.current?.close()}
          className="absolute right-0 bottom-full mb-2 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-slate-900 shadow-lg"
        >
          <X aria-hidden size={20} />
        </button>
        <Image
          src={`/landing/${current.image}.png`}
          alt={current.title}
          width={1610}
          height={835}
          unoptimized
          className="max-h-[min(85dvh,calc(100dvh-112px))] w-full rounded-xl object-contain shadow-2xl"
        />
      </dialog>
    </section>
  );
}
