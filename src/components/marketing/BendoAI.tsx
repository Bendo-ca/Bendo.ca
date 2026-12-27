"use client";

import Image from "next/image";
import { useState } from "react";
import { ChartNoAxesCombined, FileSearch, MessagesSquare, Wallet, Workflow, Wrench } from "lucide-react";

export function BendoAI({ fr }: { fr: boolean }) {
  const capabilities = [
    {
      icon: MessagesSquare,
      title: "Bendo Copilot",
      body: fr ? "Posez vos questions sur les immeubles, les rapports et les opérations dans une même conversation." : "Give property managers and executives a conversational assistant for property data, reports and day-to-day operations.",
    },
    {
      icon: ChartNoAxesCombined,
      title: fr ? "Analyse prédictive" : "Predictive Intelligence",
      body: fr ? "Prévoyez les taux d’occupation et les revenus pour évaluer le rendement du portefeuille." : "Forecast occupancy and revenue to understand how your portfolio could perform.",
    },
    {
      icon: FileSearch,
      title: fr ? "Analyse documentaire" : "Document Intelligence",
      body: fr ? "Repérez et résumez les dates, les montants et les clauses des baux, factures et contrats." : "Extract and summarize key dates, amounts and terms from leases, invoices and contracts.",
    },
    {
      icon: Workflow,
      title: fr ? "Automatisation par l’IA" : "AI Automation",
      body: fr ? "Simplifiez les tâches répétitives, du traitement des documents au suivi des demandes." : "Automate repetitive tasks, from routing documents for approval to following up on work orders.",
    },
    {
      icon: Wrench,
      title: fr ? "Entretien prédictif" : "Predictive Maintenance",
      body: fr ? "Repérez les problèmes récurrents et anticipez les besoins d’entretien des équipements." : "Spot recurring issues in service records and anticipate when equipment may need maintenance.",
    },
    {
      icon: Wallet,
      title: fr ? "Intelligence financière" : "Financial Intelligence",
      body: fr ? "Classez les dépenses, facilitez le rapprochement et détectez les anomalies de trésorerie pour mieux planifier le budget." : "Classify expenses, assist with reconciliation and flag unusual cash flow patterns for budget reviews.",
    },
  ];

  const [expanded, setExpanded] = useState(false);

  return (
    <section id="bendo-ai" aria-labelledby="ai-heading" className="mx-auto max-w-[1160px] px-6 py-12 sm:py-20">
      <div className="grid items-center gap-10 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#008443] to-[#42ae18] px-6 py-12 text-white sm:px-12 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-8 lg:px-16">
        <div>
          <h2 id="ai-heading" className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
            {fr ? "L’intelligence au cœur de l’immobilier" : "Building Intelligence Into Real Estate"}
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed sm:text-2xl">
            {fr ? "Des données immobilières aux décisions éclairées." : "From Property Data to Intelligent Decisions."}
          </p>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="ai-capabilities"
            onClick={() => setExpanded(!expanded)}
            className="mt-8 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
          >
            {expanded ? (fr ? "Voir moins" : "Show less") : (fr ? "Découvrir Bendo AI" : "Discover Bendo AI")}
          </button>
        </div>
        <div className="min-w-0">
          <p className="mb-6 text-center text-sm font-semibold uppercase tracking-[0.3em]">
            {fr ? "Intelligence artificielle" : "Artificial intelligence"}
          </p>
          <div className="relative mx-auto max-w-xl sm:py-3">
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 hidden h-full w-full sm:block">
              <path
                d="M30 17 H34 Q39 17 39 26 V36 Q39 44 45 44 H55 Q61 44 61 36 V26 Q61 17 66 17 H70 M30 50 H70 M30 83 H34 Q39 83 39 74 V64 Q39 56 45 56 H55 Q61 56 61 64 V74 Q61 83 66 83 H70"
                fill="none" stroke="white" strokeOpacity=".85" strokeWidth="2" vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="relative mx-auto mb-5 flex h-16 w-36 items-center justify-center rounded-xl bg-white px-3 sm:absolute sm:top-1/2 sm:left-1/2 sm:mb-0 sm:w-[26%] sm:-translate-x-1/2 sm:-translate-y-1/2">
              <Image src="/landing/bendo-header-logo.png" alt="Bendo" width={154} height={42} className="h-auto w-full" />
            </div>
            <ul className="relative grid grid-cols-2 gap-3 sm:grid-cols-[33%_33%] sm:justify-between sm:gap-x-0 sm:gap-y-8">
              {capabilities.map(({ icon: Icon, title }) => (
                <li key={title} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl bg-white px-2 py-3 text-center text-xs font-semibold text-slate-900 sm:flex-row sm:text-left sm:text-sm">
                  <Icon size={23} className="shrink-0 text-green-600" aria-hidden />
                  <span className="min-w-0 wrap-anywhere">{title}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div id="ai-capabilities" hidden={!expanded} className="border-t border-white/40 pt-8 lg:col-span-2">
          <h3 className="text-2xl font-semibold">{fr ? "Fonctionnalités en développement" : "Capabilities in development"}</h3>
          <ul className="mt-6 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(({ title, body }) => (
              <li key={title}>
                <h4 className="font-semibold">{title}</h4>
                <p className="mt-2 text-sm leading-relaxed">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
