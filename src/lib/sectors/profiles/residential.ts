import type { SectorProfile } from "../types";
import { DOCUMENT, INSPECTION, OPERATING_EXPENSE, WORK_ORDER, f, o, sel, st, INVITE_PARTY_ACTION } from "./helpers";

/**
 * Profil « Résidentiel » du moteur des secteurs (logements locatifs au Québec).
 *
 * Il décrit le vocabulaire, les types de logements (convention québécoise 3 ½, 4 ½…), les statuts de bail et
 * les types de frais. Les statuts de bail reprennent ceux du résidentiel d'origine (même identifiants) afin que
 * la future copie des données soit un simple transfert, sans traduction.
 *
 * Volontairement absents : le dépôt de garantie, les frais de retard, les frais de demande et tout calcul
 * d'augmentation de loyer. Ce sont des sujets encadrés par la loi ; ils ne seront offerts qu'après une
 * révision juridique (voir docs/portfolio.md). Aucune règle légale n'est encodée ici.
 *
 * Ce profil n'est actif que si `RESIDENTIAL_ENGINE_ENABLED` est allumé (voir platform/residential-engine.ts).
 */
export const residentialProfile: SectorProfile = {
  sector: "residential",
  name: { fr: "Résidentiel", en: "Residential" },
  tagline: {
    fr: "Appartements, maisons, duplex, condos, chambres : baux, loyers, entretien et locataires",
    en: "Apartments, houses, duplexes, condos, rooms: leases, rent, maintenance and tenants",
  },
  terms: {
    property: { fr: "Propriété", en: "Property" },
    properties: { fr: "Propriétés", en: "Properties" },
    space: { fr: "Logement", en: "Unit" },
    spaces: { fr: "Logements", en: "Units" },
    party: { fr: "Locataire", en: "Tenant" },
    parties: { fr: "Locataires", en: "Tenants" },
    agreement: { fr: "Bail", en: "Lease" },
    agreements: { fr: "Baux", en: "Leases" },
  },
  capacityIsBeds: false,
  ratePeriods: ["month"],
  defaultRatePeriod: "month",
  // Un bail peut être à durée indéterminée : la date de fin est facultative.
  agreementRequiresEnd: false,
  propertyFields: [
    sel("buildingType", "Type d'immeuble", "Building type", [
      o("house", "Maison", "House"),
      o("duplex", "Duplex", "Duplex"),
      o("triplex", "Triplex", "Triplex"),
      o("plex", "Quadruplex et plus", "Fourplex and larger"),
      o("multi_unit", "Immeuble à logements", "Apartment building"),
      o("condo", "Condo", "Condo"),
      o("townhouse", "Maison de ville", "Townhouse"),
    ]),
    f("yearBuilt", "number", "Année de construction", "Year built", { min: 1700, max: 2200 }),
    f("parkingSpaces", "number", "Places de stationnement", "Parking spaces", { min: 0 }),
  ],
  spaceTypes: [
    o("studio", "Studio", "Studio"),
    o("one_and_half", "1 ½", "1½"),
    o("two_and_half", "2 ½", "2½"),
    o("three_and_half", "3 ½", "3½"),
    o("four_and_half", "4 ½", "4½"),
    o("five_and_half", "5 ½", "5½"),
    o("six_and_half_plus", "6 ½ et plus", "6½ and larger"),
    o("room", "Chambre", "Room"),
    o("whole_house", "Maison complète", "Whole house"),
  ],
  spaceFields: [
    f("bedrooms", "number", "Chambres à coucher", "Bedrooms", { min: 0, max: 20 }),
    f("bathrooms", "number", "Salles de bain", "Bathrooms", { min: 0, max: 20 }),
    f("floor", "text", "Étage", "Floor", { maxLength: 20 }),
    f("furnished", "boolean", "Meublé", "Furnished"),
    f("accessible", "boolean", "Accessible", "Accessible"),
  ],
  partyKinds: [
    o("tenant", "Locataire", "Tenant"),
    o("co_tenant", "Colocataire", "Co-tenant"),
    o("guarantor", "Garant", "Guarantor"),
    o("emergency_contact", "Contact d'urgence", "Emergency contact"),
  ],
  partyFields: [sel("preferredLanguage", "Langue préférée", "Preferred language", [o("fr", "Français", "French"), o("en", "Anglais", "English")])],
  agreementTypes: [o("lease", "Bail", "Lease"), o("sublease", "Sous-location", "Sublease"), o("lease_assignment", "Cession de bail", "Lease assignment")],
  // Mêmes identifiants que les statuts de bail d'origine : draft, pending_signature, active, expired, terminated, renewed.
  agreementStatuses: [
    st("draft", "Brouillon", "Draft"),
    st("pending_signature", "En attente de signature", "Pending signature"),
    st("active", "Actif", "Active", { occupying: true }),
    st("expired", "Échu", "Expired"),
    st("terminated", "Résilié", "Terminated", { terminal: true }),
    st("renewed", "Renouvelé", "Renewed", { terminal: true }),
  ],
  agreementFields: [
    f("paymentDay", "number", "Jour de paiement du loyer (1 à 31)", "Rent payment day (1-31)", { min: 1, max: 31 }),
    f("includedServices", "text", "Services inclus (chauffage, eau chaude, électricité…)", "Included services (heating, hot water, electricity…)", { maxLength: 300 }),
    f("signedOn", "date", "Date de signature", "Signed on"),
  ],
  // Les frais encadrés par la loi (dépôt, retard, demande) sont absents tant qu'une révision juridique n'a pas eu lieu.
  chargeKinds: [
    o("rent", "Loyer", "Rent"),
    o("parking_fee", "Stationnement", "Parking"),
    o("storage_fee", "Rangement", "Storage"),
    o("utility", "Services publics", "Utilities"),
    o("repair", "Réparation", "Repair"),
    o("cleaning", "Nettoyage", "Cleaning"),
    o("other", "Autre", "Other"),
  ],
  records: [OPERATING_EXPENSE, WORK_ORDER, INSPECTION, DOCUMENT],
  actions: [INVITE_PARTY_ACTION, 
    {
      id: "generate-monthly-charges",
      label: { fr: "Générer les loyers du mois", en: "Generate monthly rent" },
      description: { fr: "Un loyer par bail actif, au prorata si le bail commence ou finit en cours de mois.", en: "One rent charge per active lease, prorated if the lease starts or ends mid-month." },
    },
  ],
};
