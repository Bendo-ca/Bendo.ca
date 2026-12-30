/**
 * Bendo - Copie du résidentiel d'origine vers le nouveau système (moteur des secteurs)
 *
 * Copie, pour chaque propriétaire, ses propriétés, logements, locataires, baux et factures dans son organisation,
 * sans rien supprimer ni modifier dans les données d'origine. Relancer l'outil ne crée aucun doublon.
 *
 * Par défaut c'est un ESSAI À BLANC : rien n'est écrit, l'outil affiche seulement ce qu'il copierait et les points à vérifier.
 * La vraie copie demande deux options écrites exprès :  --apply  et  --backup-done  (« j'ai fait une sauvegarde »).
 *
 * Options :
 *   --apply            écrit réellement la copie (exige --backup-done)
 *   --backup-done      confirme qu'une sauvegarde des bases a été faite juste avant
 *   --owner=<id>       ne traite qu'un seul propriétaire (identifiant de son compte)
 *   --report=<fichier> écrit le rapport en JSON (identifiants seulement, aucun nom ni courriel)
 *
 * Usage (installation Docker) :
 *   docker compose --env-file .env.production run --rm migrate npm run residential:copy
 *   docker compose --env-file .env.production run --rm migrate npm run residential:copy -- --apply --backup-done
 */
import { writeFileSync } from "node:fs";
import connectDB, { disconnectDB, waitForDatabaseIndexes } from "../lib/mongodb";
import { copyResidentialToEngine } from "../lib/portfolio/copy-server";
import { COPY_ENTITIES, COPY_WARNING_CODES } from "../lib/portfolio/copy-model";

const WARNING_TEXT: Record<(typeof COPY_WARNING_CODES)[number], string> = {
  owner_not_found: "propriété dont le propriétaire est introuvable ou n'est pas un propriétaire : non copiée",
  owner_is_admin: "propriété appartenant à un compte administrateur Bendo : non copiée (pas d'organisation pour l'administrateur)",
  owner_inactive: "propriétaire désactivé : non copié",
  non_residential_type: "propriété de type commercial/bureau/local : copiée comme résidentielle, à reclasser plus tard",
  unmapped_property_type: "type de propriété inconnu : copié sans type de bâtiment",
  manager_differs: "gestionnaire différent du propriétaire : le gestionnaire n'est pas ajouté automatiquement à l'organisation",
  property_pending_approval: "propriété non approuvée pour la vitrine publique : copiée comme active (l'état d'origine est gardé à part)",
  lease_missing_tenant: "bail dont le locataire est introuvable : copié sans fiche locataire",
  lease_missing_unit: "bail dont le logement est introuvable : non copié",
  lease_unknown_status: "bail à statut inconnu : copié comme brouillon",
  lease_pending_mapped: "bail « en attente » : copié comme « en attente de signature »",
  deposit_nonzero: "bail avec dépôt de garantie : copié tel quel, À FAIRE VÉRIFIER par un juriste",
  late_fee_or_pet_deposit_nonzero: "bail avec frais de retard ou dépôt pour animaux : conservé dans les conditions d'origine, À FAIRE VÉRIFIER par un juriste",
  duplicate_unit_code: "deux logements de même numéro dans une propriété : le second a reçu un suffixe",
  charge_kind_unmapped: "facture d'une catégorie sans équivalent : copiée comme « autre »",
  invoice_missing_amount: "facture sans montant : copiée à 0 $",
  invoice_orphan: "facture sans propriété ni bail retrouvables : non copiée",
  maintenance_orphan: "demande d'entretien dont la propriété est introuvable : non copiée",
  maintenance_unknown_status: "demande d'entretien à statut inconnu : copiée comme « ouverte »",
  maintenance_images_not_copied: "demande d'entretien avec photos : copiée sans les photos (elles restent dans les écrans d'origine)",
  inspection_orphan: "inspection dont la propriété est introuvable : non copiée",
  inspection_cancelled_not_copied: "inspection annulée : non copiée (le moteur n'a pas d'état « annulée »), reste visible dans les écrans d'origine",
  inspection_details_not_copied: "inspection copiée en résumé seulement : les éléments, photos et signatures restent dans les écrans d'origine",
  document_orphan: "document sans propriété ni bail retrouvables : non copié",
  document_status_approximated: "document « en attente », « brouillon » ou « signé » : copié comme « valide » (l'état d'origine est gardé à part)",
  document_file_not_copied: "document copié sans son fichier, ses accès ni ses signatures : le fichier reste dans les écrans d'origine",
};

const ENTITY_TEXT: Record<(typeof COPY_ENTITIES)[number], string> = {
  organizations: "organisations",
  properties: "propriétés",
  spaces: "logements",
  parties: "locataires",
  agreements: "baux",
  charges: "factures (frais)",
  records: "entretien, inspections et documents",
};

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const apply = flag("apply");
  if (apply && !flag("backup-done")) {
    console.error("Refusé : la vraie copie exige d'avoir fait une sauvegarde juste avant. Faites la sauvegarde, puis relancez avec --apply --backup-done.");
    process.exit(1);
  }
  const ownerId = option("owner");
  if (ownerId && !/^[a-f0-9]{24}$/i.test(ownerId)) {
    console.error("Refusé : --owner doit être l'identifiant du compte (24 caractères hexadécimaux).");
    process.exit(1);
  }

  console.log(apply ? "COPIE RÉELLE (rien n'est supprimé ni modifié dans les données d'origine)" : "ESSAI À BLANC (rien n'est écrit)");
  await connectDB();
  const result = await copyResidentialToEngine({ apply, ownerId, log: (message) => console.log(` - ${message}`) });

  console.log(`\nPropriétaires concernés : ${result.owners}`);
  for (const entity of COPY_ENTITIES) {
    const { toCreate, existing } = result.counts[entity];
    console.log(`  ${ENTITY_TEXT[entity]} : ${toCreate} ${apply ? "créé(s)" : "à créer"}, ${existing} déjà copié(s)`);
  }
  const codes = COPY_WARNING_CODES.filter((code) => result.warnings[code]);
  if (codes.length) {
    console.log("\nPoints à vérifier :");
    for (const code of codes) console.log(`  ${result.warnings[code]!.count} × ${WARNING_TEXT[code]}`);
  }
  if (result.errors.length) {
    console.log(`\nErreurs (${result.errors.length}) :`);
    for (const error of result.errors) console.log(`  ${error.ownerRef} : ${error.message}`);
  }
  const reportPath = option("report");
  if (reportPath) {
    writeFileSync(reportPath, JSON.stringify(result, null, 2));
    console.log(`\nRapport écrit : ${reportPath}`);
  }
  if (!apply) console.log("\nEssai terminé. Pour copier vraiment : faire une sauvegarde, puis relancer avec --apply --backup-done.");

  await waitForDatabaseIndexes();
  await disconnectDB();
  process.exit(result.errors.length ? 2 : 0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
