import type { SectorProfile } from "../types";
import { INSPECTION, OPERATING_EXPENSE, WORK_ORDER, f, o, sel, st } from "./helpers";

const channels = [o("direct", "Direct", "Direct"), o("phone", "Téléphone", "Phone"), o("walk_in", "Sans réservation", "Walk-in"), o("ota", "Agence en ligne", "Online travel agency"), o("corporate", "Entreprise", "Corporate"), o("group", "Groupe", "Group")];

export const hospitalityProfile: SectorProfile = {
  sector: "hospitality",
  name: { fr: "Hôtellerie", en: "Hospitality" },
  tagline: { fr: "Réservations, arrivées et départs, folio et indicateurs hôteliers", en: "Reservations, check-in/out, folios and hotel metrics" },
  terms: {
    property: { fr: "Établissement", en: "Property" },
    properties: { fr: "Établissements", en: "Properties" },
    space: { fr: "Chambre", en: "Room" },
    spaces: { fr: "Chambres", en: "Rooms" },
    party: { fr: "Client", en: "Guest" },
    parties: { fr: "Clients", en: "Guests" },
    agreement: { fr: "Séjour", en: "Stay" },
    agreements: { fr: "Séjours", en: "Stays" },
  },
  capacityIsBeds: false,
  ratePeriods: ["night"],
  defaultRatePeriod: "night",
  agreementRequiresEnd: true,
  propertyFields: [
    f("accommodationTaxPercent", "percent", "Taxe d'hébergement (%) — à confirmer avec votre comptable", "Accommodation tax (%) — confirm with your accountant", { max: 100 }),
    f("freeCancelHoursBefore", "number", "Annulation gratuite jusqu'à (heures avant l'arrivée)", "Free cancellation until (hours before arrival)", { min: 0, max: 720 }),
    f("cancellationFeeNights", "number", "Frais d'annulation tardive (nuits)", "Late cancellation fee (nights)", { min: 0, max: 30 }),
    f("starRating", "number", "Classification", "Star rating", { min: 0, max: 5 }),
  ],
  spaceTypes: [o("standard", "Standard", "Standard"), o("deluxe", "Supérieure", "Deluxe"), o("suite", "Suite", "Suite"), o("accessible", "Accessible", "Accessible"), o("apartment", "Appartement", "Apartment")],
  spaceFields: [sel("housekeepingStatus", "Entretien ménager", "Housekeeping", [o("clean", "Propre", "Clean"), o("dirty", "À nettoyer", "Dirty"), o("inspected", "Inspectée", "Inspected")]), f("bedType", "text", "Lits", "Beds", { maxLength: 80 })],
  partyKinds: [o("guest", "Client", "Guest"), o("company", "Entreprise", "Company"), o("group_contact", "Contact de groupe", "Group contact")],
  partyFields: [f("preferences", "text", "Préférences", "Preferences", { maxLength: 300 }), f("loyaltyNumber", "text", "Numéro de fidélité", "Loyalty number", { maxLength: 40 })],
  agreementTypes: [o("reservation", "Réservation", "Reservation"), o("walk_in", "Sans réservation", "Walk-in"), o("group", "Groupe", "Group")],
  agreementStatuses: [st("booked", "Réservé", "Booked", { occupying: true }), st("in_house", "En chambre", "In house", { occupying: true }), st("checked_out", "Départ effectué", "Checked out", { terminal: true }), st("cancelled", "Annulé", "Cancelled", { terminal: true }), st("no_show", "Absence", "No-show", { terminal: true })],
  agreementFields: [f("adults", "number", "Adultes", "Adults", { min: 1, max: 20 }), f("children", "number", "Enfants", "Children", { min: 0, max: 20 }), sel("channel", "Canal", "Channel", channels), f("ratePlan", "text", "Plan tarifaire", "Rate plan", { maxLength: 80 }), f("taxExempt", "boolean", "Exempté de taxe", "Tax exempt")],
  chargeKinds: [o("room", "Chambre", "Room"), o("tax", "Taxe d'hébergement", "Accommodation tax"), o("food", "Restauration", "Food and beverage"), o("service", "Service", "Service"), o("parking", "Stationnement", "Parking"), o("cancellation_fee", "Frais d'annulation", "Cancellation fee"), o("adjustment", "Ajustement", "Adjustment"), o("refund", "Remboursement", "Refund"), o("other", "Autre", "Other")],
  records: [
    { kind: "inquiry", label: { fr: "Demande de réservation", en: "Booking inquiry" }, area: "occupancy", fields: [f("guestName", "text", "Client", "Guest", { required: true, maxLength: 120 }), f("arrival", "date", "Arrivée", "Arrival"), f("nights", "number", "Nuits", "Nights", { min: 1, max: 365 }), sel("channel", "Canal", "Channel", channels)], statuses: [o("new", "Nouvelle", "New"), o("converted", "Convertie en séjour", "Converted"), o("lost", "Perdue", "Lost")], dateField: "arrival" },
    { kind: "housekeeping_task", label: { fr: "Tâche d'entretien ménager", en: "Housekeeping task" }, fields: [f("taskDate", "date", "Date", "Date", { required: true }), sel("taskType", "Type", "Type", [o("checkout_clean", "Nettoyage au départ", "Check-out clean"), o("stayover", "Séjour prolongé", "Stay-over"), o("deep_clean", "Nettoyage en profondeur", "Deep clean")]), f("assignedTo", "text", "Assignée à", "Assigned to", { maxLength: 120 })], statuses: [o("todo", "À faire", "To do"), o("in_progress", "En cours", "In progress"), o("done", "Fait", "Done"), o("inspected", "Inspecté", "Inspected")], dateField: "taskDate" },
    { kind: "event_booking", label: { fr: "Événement ou salle", en: "Event or conference booking" }, area: "occupancy", fields: [f("startAt", "datetime", "Début", "Start", { required: true }), f("endAt", "datetime", "Fin", "End", { required: true }), f("room", "text", "Salle", "Room", { maxLength: 80 }), f("attendees", "number", "Participants", "Attendees", { min: 1 })], statuses: [o("tentative", "Provisoire", "Tentative"), o("confirmed", "Confirmé", "Confirmed"), o("cancelled", "Annulé", "Cancelled")], dateField: "startAt" },
    { kind: "guest_message", label: { fr: "Message au client", en: "Guest message" }, area: "occupancy", fields: [f("body", "longtext", "Message", "Message", { required: true }), sel("direction", "Sens", "Direction", [o("outbound", "Envoyé", "Sent"), o("inbound", "Reçu", "Received")])], statuses: [o("draft", "Brouillon", "Draft"), o("sent", "Envoyé", "Sent"), o("read", "Lu", "Read")] },
    { kind: "night_audit", label: { fr: "Audit de nuit", en: "Night audit" }, area: "finance", fields: [f("auditDate", "date", "Nuit auditée", "Audited night", { required: true }), f("roomsPosted", "number", "Chambres imputées", "Rooms posted", { min: 0 }), f("amountCents", "money", "Montant imputé ($)", "Amount posted ($)")], statuses: [o("closed", "Fermé", "Closed")], dateField: "auditDate", titleFields: ["auditDate"] },
    OPERATING_EXPENSE,
    WORK_ORDER,
    INSPECTION,
  ],
  actions: [
    { id: "availability", label: { fr: "Chambres disponibles", en: "Room availability" }, description: { fr: "Chambres libres entre deux dates (sans chevauchement avec un séjour).", en: "Rooms free between two dates (no overlapping stay)." } },
    { id: "check-in", label: { fr: "Enregistrer l'arrivée", en: "Check in" }, description: { fr: "Passe un séjour « Réservé » à « En chambre » et marque la chambre occupée.", en: "Moves a booked stay to in-house and marks the room occupied." } },
    { id: "check-out", label: { fr: "Enregistrer le départ", en: "Check out" }, description: { fr: "Clôt le séjour, libère la chambre et la marque à nettoyer.", en: "Closes the stay, frees the room and marks it dirty." } },
    { id: "night-audit", label: { fr: "Audit de nuit", en: "Night audit" }, description: { fr: "Impute au folio les nuits manquantes (et la taxe si elle est configurée).", en: "Posts any missing nights to folios (plus tax when configured)." } },
    { id: "cancel-stay", label: { fr: "Annuler un séjour", en: "Cancel a stay" }, description: { fr: "Annule le séjour et ajoute les frais de la politique d'annulation, s'il y a lieu.", en: "Cancels the stay and adds the cancellation-policy fee when due." } },
  ],
};
