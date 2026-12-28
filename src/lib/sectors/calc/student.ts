/** Résidences étudiantes : jumelage de colocataires, créneaux d'emménagement, taux de préinscription et de renouvellement. */

export type RoommateProfile = {
  id: string;
  sleep: "early" | "late" | "flexible";
  /** 1 (très désordonné) à 5 (très ordonné). */
  cleanliness: number;
  smoking: boolean;
  guests: "rarely" | "sometimes" | "often";
  study: "quiet" | "social" | "mixed";
  gender?: string;
  /** « same » : veut le même genre. Toute autre valeur ou absence : aucune préférence. */
  genderPreference?: "same" | "any";
};

const GUEST_RANK = { rarely: 0, sometimes: 1, often: 2 } as const;

/** Score de compatibilité de 0 à 100 ; le tabagisme et la préférence de genre sont éliminatoires. */
export function roommateCompatibility(a: RoommateProfile, b: RoommateProfile): number {
  if (a.smoking !== b.smoking) return 0;
  if ((a.genderPreference === "same" || b.genderPreference === "same") && a.gender !== b.gender) return 0;
  const sleep = a.sleep === b.sleep ? 30 : a.sleep === "flexible" || b.sleep === "flexible" ? 20 : 0;
  const cleanliness = 30 * (1 - Math.min(4, Math.abs(a.cleanliness - b.cleanliness)) / 4);
  const gap = Math.abs(GUEST_RANK[a.guests] - GUEST_RANK[b.guests]);
  const guests = gap === 0 ? 20 : gap === 1 ? 10 : 0;
  const study = a.study === b.study ? 20 : a.study === "mixed" || b.study === "mixed" ? 12 : 0;
  return Math.round(sleep + cleanliness + guests + study);
}

/** Jumelage glouton par meilleur score (égalités départagées par identifiant). Un score nul ne forme jamais de paire. */
export function suggestRoommatePairs(profiles: readonly RoommateProfile[]) {
  const scored: { a: string; b: string; score: number }[] = [];
  for (let i = 0; i < profiles.length; i += 1) {
    for (let j = i + 1; j < profiles.length; j += 1) {
      const score = roommateCompatibility(profiles[i], profiles[j]);
      if (score > 0) {
        const [a, b] = [profiles[i].id, profiles[j].id].sort();
        scored.push({ a, b, score });
      }
    }
  }
  scored.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const used = new Set<string>();
  const pairs: { a: string; b: string; score: number }[] = [];
  for (const candidate of scored) {
    if (used.has(candidate.a) || used.has(candidate.b)) continue;
    used.add(candidate.a);
    used.add(candidate.b);
    pairs.push(candidate);
  }
  return { pairs, unpaired: profiles.map((profile) => profile.id).filter((id) => !used.has(id)).sort() };
}

/** Répartit les étudiants dans les créneaux d'emménagement ou de départ, dans l'ordre, sans dépasser les capacités. */
export function assignMoveSlots(studentIds: readonly string[], slots: readonly { id: string; capacity: number }[]) {
  const assignments: { studentId: string; slotId: string }[] = [];
  let index = 0;
  for (const slot of slots) {
    for (let used = 0; used < Math.max(0, slot.capacity) && index < studentIds.length; used += 1) {
      assignments.push({ studentId: studentIds[index], slotId: slot.id });
      index += 1;
    }
  }
  return { assignments, unassigned: studentIds.slice(index) };
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 10_000) / 100 : 0);

/** Lits déjà promis pour la prochaine période / total des lits. */
export const preLeasingPct = (signedBeds: number, totalBeds: number) => pct(signedBeds, totalBeds);
/** Étudiants dont la caution est complète / étudiants à garantir. */
export const guarantorCompletionPct = (completed: number, students: number) => pct(completed, students);
/** Ententes renouvelées / ententes arrivant à échéance. */
export const renewalRatePct = (renewed: number, expiring: number) => pct(renewed, expiring);

export function revenuePerBedCents(monthlyRevenueCents: number, beds: number): number {
  return beds > 0 ? Math.round(monthlyRevenueCents / beds) : 0;
}

export function turnoverCostPerMoveOutCents(totalCostCents: number, moveOuts: number): number {
  return moveOuts > 0 ? Math.round(totalCostCents / moveOuts) : 0;
}
