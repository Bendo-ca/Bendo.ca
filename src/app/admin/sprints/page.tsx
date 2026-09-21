"use client";

import React, { useState, useEffect } from "react";

interface Ticket {
  id: string;
  title: string;
  assignee: string;
  sprint: string;
  points: number;
  status: "BACKLOG" | "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
  branch: string;
  description: string;
}

const COLUMNS: { key: Ticket["status"]; label: string; bg: string; border: string; text: string }[] = [
  { key: "BACKLOG", label: "Backlog", bg: "bg-slate-100 dark:bg-slate-800/50", border: "border-slate-300 dark:border-slate-700", text: "text-slate-600 dark:text-slate-400" },
  { key: "TODO", label: "À Faire (To Do)", bg: "bg-blue-50 dark:bg-blue-950/30", border: "border-blue-300 dark:border-blue-800", text: "text-blue-700 dark:text-blue-400" },
  { key: "IN_PROGRESS", label: "En Cours (In Progress)", bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-300 dark:border-amber-800", text: "text-amber-700 dark:text-amber-400" },
  { key: "IN_REVIEW", label: "En Revue / PR", bg: "bg-purple-50 dark:bg-purple-950/30", border: "border-purple-300 dark:border-purple-800", text: "text-purple-700 dark:text-purple-400" },
  { key: "DONE", label: "Terminé (Done)", bg: "bg-emerald-50 dark:bg-emerald-950/30", border: "border-emerald-300 dark:border-emerald-800", text: "text-emerald-700 dark:text-emerald-400" },
];

export default function SprintsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSprint, setSelectedSprint] = useState<string>("Sprint 1");
  const [selectedAssignee, setSelectedAssignee] = useState<string>("Tous");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/sprints/tickets");
      const data = await res.json();
      if (data.success) {
        setTickets(data.tickets);
      }
    } catch (err) {
      console.error("Error fetching tickets:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (ticketId: string, newStatus: Ticket["status"]) => {
    try {
      setUpdatingId(ticketId);
      // Optimistic update
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: newStatus } : t))
      );

      const res = await fetch("/api/sprints/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId, newStatus }),
      });

      const data = await res.json();
      if (!data.success) {
        // revert on error
        fetchTickets();
      }
    } catch (err) {
      console.error("Error updating status:", err);
      fetchTickets();
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredTickets = tickets.filter((t) => {
    const matchSprint = selectedSprint === "Tous" || t.sprint === selectedSprint;
    const matchAssignee = selectedAssignee === "Tous" || t.assignee === selectedAssignee;
    return matchSprint && matchAssignee;
  });

  const totalPoints = filteredTickets.reduce((acc, t) => acc + t.points, 0);
  const donePoints = filteredTickets
    .filter((t) => t.status === "DONE")
    .reduce((acc, t) => acc + t.points, 0);
  const progressPercent = totalPoints > 0 ? Math.round((donePoints / totalPoints) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-6 font-sans">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-2xl p-6 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-2xl">🚀</span>
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  Gestionnaire Interactif de Sprints — Bendo.ca
                </h1>
              </div>
              <p className="text-slate-400 text-sm mt-1">
                Tableau Scrum / Kanban interactif en temps réel pour Sif & Karim
              </p>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Sprint Filter */}
              <div className="flex items-center gap-2 bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-700">
                <span className="text-xs font-semibold text-slate-400">Sprint :</span>
                <select
                  value={selectedSprint}
                  onChange={(e) => setSelectedSprint(e.target.value)}
                  className="bg-transparent text-sm text-white font-medium focus:outline-none cursor-pointer"
                >
                  <option value="Tous" className="bg-slate-800">Tous les Sprints</option>
                  <option value="Sprint 1" className="bg-slate-800">Sprint 1 (Semaine 1)</option>
                  <option value="Sprint 2" className="bg-slate-800">Sprint 2 (Semaine 2)</option>
                  <option value="Sprint 3" className="bg-slate-800">Sprint 3 (Semaine 3)</option>
                </select>
              </div>

              {/* Assignee Filter */}
              <div className="flex items-center gap-2 bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-700">
                <span className="text-xs font-semibold text-slate-400">Assigné à :</span>
                <select
                  value={selectedAssignee}
                  onChange={(e) => setSelectedAssignee(e.target.value)}
                  className="bg-transparent text-sm text-white font-medium focus:outline-none cursor-pointer"
                >
                  <option value="Tous" className="bg-slate-800">Tous (Sif & Karim)</option>
                  <option value="Sif" className="bg-slate-800">Sif</option>
                  <option value="Karim" className="bg-slate-800">Karim</option>
                </select>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-6 pt-4 border-t border-slate-700/60">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-300 font-semibold">
                Progression du {selectedSprint} : <span className="text-emerald-400">{donePoints}</span> / {totalPoints} pts ({progressPercent}%)
              </span>
              <span className="text-slate-400">
                {filteredTickets.filter((t) => t.status === "DONE").length} / {filteredTickets.length} tickets terminés
              </span>
            </div>
            <div className="w-full bg-slate-700 rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Board */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-5 gap-4">
        {COLUMNS.map((col) => {
          const colTickets = filteredTickets.filter((t) => t.status === col.key);
          const colPoints = colTickets.reduce((acc, t) => acc + t.points, 0);

          return (
            <div
              key={col.key}
              className={`rounded-xl border p-4 ${col.bg} ${col.border} flex flex-col min-h-[500px]`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-700/40">
                <span className={`font-bold text-sm ${col.text}`}>{col.label}</span>
                <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-semibold">
                  {colTickets.length} ({colPoints}pt)
                </span>
              </div>

              {/* Tickets List */}
              <div className="space-y-3 flex-1 overflow-y-auto">
                {loading ? (
                  <div className="text-xs text-slate-500 text-center py-6">Chargement...</div>
                ) : colTickets.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-6 italic border border-dashed border-slate-700/50 rounded-lg">
                    Aucun ticket
                  </div>
                ) : (
                  colTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="bg-slate-800/90 hover:bg-slate-800 border border-slate-700 rounded-xl p-3 shadow-lg transition-all"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-xs font-mono font-bold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800">
                          {ticket.id}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded ${
                            ticket.assignee === "Sif"
                              ? "bg-indigo-950 text-indigo-300 border border-indigo-800"
                              : "bg-teal-950 text-teal-300 border border-teal-800"
                          }`}
                        >
                          {ticket.assignee}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-slate-100 mb-1 leading-snug">
                        {ticket.title}
                      </h4>
                      <p className="text-xs text-slate-400 mb-3 line-clamp-2">
                        {ticket.description}
                      </p>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-700/60 text-xs">
                        <span className="text-slate-400 font-mono">
                          {ticket.points} pts • <code className="text-slate-300">{ticket.branch}</code>
                        </span>

                        {/* Interactive Status Changer Selector */}
                        <select
                          value={ticket.status}
                          disabled={updatingId === ticket.id}
                          onChange={(e) =>
                            handleStatusChange(ticket.id, e.target.value as Ticket["status"])
                          }
                          className="bg-slate-900 border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 focus:outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="BACKLOG">Backlog</option>
                          <option value="TODO">À Faire</option>
                          <option value="IN_PROGRESS">En Cours</option>
                          <option value="IN_REVIEW">En Revue</option>
                          <option value="DONE">Terminé</option>
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
