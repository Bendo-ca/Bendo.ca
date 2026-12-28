/** Hôtellerie : séjours, indicateurs de chambre (ADR, RevPAR), folio, taxe d'hébergement configurable, annulation. */
import { addDays, daysBetween, intervalsOverlap, startOfUtcDay } from "./common";

export const REVENUE_STAY_STATUSES = ["booked", "in_house", "checked_out"] as const;

export type Stay = {
  id: string;
  spaceId: string;
  status: string;
  startDate: Date;
  endDate: Date;
  rateCents: number;
  channel?: string;
};

/** Nuits d'un séjour qui tombent dans la fenêtre [from, to[ (la nuit de départ n'est pas comptée). */
export function nightsInWindow(stay: Pick<Stay, "startDate" | "endDate">, from: Date, to: Date): number {
  const start = Math.max(startOfUtcDay(stay.startDate).getTime(), startOfUtcDay(from).getTime());
  const end = Math.min(startOfUtcDay(stay.endDate).getTime(), startOfUtcDay(to).getTime());
  return end > start ? Math.round((end - start) / 86_400_000) : 0;
}

export function hospitalityStats(input: { rooms: readonly { id: string; status: string }[]; stays: readonly Stay[]; from: Date; to: Date }) {
  const days = Math.max(0, daysBetween(input.from, input.to));
  const liveRooms = input.rooms.filter((room) => room.status !== "offline").length;
  const available = liveRooms * days;
  const revenueStays = input.stays.filter((stay) => (REVENUE_STAY_STATUSES as readonly string[]).includes(stay.status));

  let sold = 0;
  let revenue = 0;
  const byChannel: Record<string, number> = {};
  for (const stay of revenueStays) {
    const nights = nightsInWindow(stay, input.from, input.to);
    sold += nights;
    revenue += nights * stay.rateCents;
    const channel = stay.channel || "direct";
    byChannel[channel] = (byChannel[channel] ?? 0) + nights * stay.rateCents;
  }

  const startedInWindow = input.stays.filter((stay) => stay.startDate >= startOfUtcDay(input.from) && stay.startDate < startOfUtcDay(input.to));
  const cancelled = startedInWindow.filter((stay) => stay.status === "cancelled" || stay.status === "no_show").length;
  const stayedInWindow = startedInWindow.filter((stay) => (REVENUE_STAY_STATUSES as readonly string[]).includes(stay.status));
  const round2 = (value: number) => Math.round(value * 100) / 100;

  return {
    availableRoomNights: available,
    soldRoomNights: sold,
    roomRevenueCents: revenue,
    occupancyPct: available > 0 ? round2((sold / available) * 100) : 0,
    adrCents: sold > 0 ? Math.round(revenue / sold) : 0,
    revparCents: available > 0 ? Math.round(revenue / available) : 0,
    cancellationRatePct: startedInWindow.length > 0 ? round2((cancelled / startedInWindow.length) * 100) : 0,
    averageLengthOfStayNights: stayedInWindow.length
      ? round2(stayedInWindow.reduce((sum, stay) => sum + Math.max(0, daysBetween(stay.startDate, stay.endDate)), 0) / stayedInWindow.length)
      : 0,
    revenueByChannelCents: byChannel,
  };
}

/** Chambres libres sur [start, end[ : ni hors service, ni réservées ou occupées par un séjour qui chevauche. */
export function availableRooms(rooms: readonly { id: string; status: string }[], stays: readonly Stay[], start: Date, end: Date): string[] {
  const blocking = stays.filter((stay) => (REVENUE_STAY_STATUSES as readonly string[]).includes(stay.status));
  return rooms
    .filter((room) => room.status !== "offline" && room.status !== "maintenance")
    .filter((room) => !blocking.some((stay) => stay.spaceId === room.id && intervalsOverlap({ start: stay.startDate, end: stay.endDate }, { start, end })))
    .map((room) => room.id);
}

/** Taxe d'hébergement : le taux est un réglage de l'établissement, sans valeur par défaut codée ici. */
export function accommodationTaxCents(subtotalCents: number, ratePercent: number | undefined): number {
  return ratePercent && ratePercent > 0 ? Math.round((subtotalCents * ratePercent) / 100) : 0;
}

export type FolioCharge = { kind: string; amountCents: number; paidCents: number; status: "pending" | "paid" | "void" };

/** Total du folio d'un client ; les ajustements et remboursements sont négatifs et diminuent le solde. */
export function folioTotals(charges: readonly FolioCharge[]) {
  let room = 0, tax = 0, other = 0, adjustments = 0, paid = 0;
  for (const charge of charges) {
    if (charge.status === "void") continue;
    if (charge.kind === "room") room += charge.amountCents;
    else if (charge.kind === "tax") tax += charge.amountCents;
    else if (charge.kind === "adjustment" || charge.kind === "refund") adjustments += charge.amountCents;
    else other += charge.amountCents;
    paid += charge.status === "paid" ? Math.max(0, charge.amountCents) : charge.paidCents;
  }
  const total = room + tax + other + adjustments;
  return { roomCents: room, taxCents: tax, otherCents: other, adjustmentsCents: adjustments, totalCents: total, paidCents: paid, balanceCents: total - paid };
}

/** Frais d'annulation : gratuit jusqu'à `freeCancelHoursBefore` heures avant l'arrivée, ensuite `feeNights` nuits (au plus la durée du séjour). */
export function cancellationFeeCents(input: { checkIn: Date; cancelledAt: Date; nightlyRateCents: number; nights: number; freeCancelHoursBefore: number; feeNights: number }): number {
  const hoursBefore = (input.checkIn.getTime() - input.cancelledAt.getTime()) / 3_600_000;
  if (hoursBefore >= input.freeCancelHoursBefore) return 0;
  return Math.min(Math.max(0, input.feeNights), Math.max(0, input.nights)) * input.nightlyRateCents;
}

/** Nuits dont le montant n'a pas encore été imputé au folio, jusqu'à la nuit d'audit incluse. */
export function nightsToPost(stay: Pick<Stay, "startDate" | "endDate">, postedNightKeys: ReadonlySet<string>, auditDate: Date): Date[] {
  const nights: Date[] = [];
  const last = startOfUtcDay(auditDate);
  for (let night = startOfUtcDay(stay.startDate); night < startOfUtcDay(stay.endDate) && night <= last; night = addDays(night, 1)) {
    if (!postedNightKeys.has(night.toISOString().slice(0, 10))) nights.push(night);
  }
  return nights;
}
