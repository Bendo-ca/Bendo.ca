/**
 * Bendo - Compte de test avec l'abonnement maximal
 *
 * Crée un propriétaire (compte approuvé et actif) et son organisation « Entreprise de test » :
 * plan Entreprise, les 8 secteurs ouverts, lui-même administrateur de l'organisation.
 * Sert à essayer toutes les fonctions sur une installation locale.
 *
 * Le mot de passe se tape ici, ne s'affiche pas, n'est ni enregistré ni affiché ensuite.
 * L'outil refuse de s'exécuter si l'adresse de l'application n'est pas celle de la machine locale.
 *
 * Usage (installation Docker locale) :
 *   docker compose --env-file .env.production run --rm migrate npm run test-account:create
 */
import { createInterface } from "node:readline";
import type mongoose from "mongoose";
import connectDB from "../lib/mongodb";
import { User } from "../models";
import Organization from "../models/Organization";
import OrganizationMember from "../models/OrganizationMember";
import ModuleEntitlement from "../models/ModuleEntitlement";
import { createDemoUser } from "../lib/users/create-demo-user";
import { PASSWORD_MIN_LENGTH, validatePasswordStrength } from "../lib/password-policy";
import { removeSqlUser } from "../lib/user-sync";
import { PROPERTY_SECTORS } from "../lib/platform/catalog";
import { entitlementsForSectors } from "../lib/platform/workspace-plan";
import { isLocalAppUrl } from "../lib/platform/local-guard";
import { UserRole } from "../types";

const ORGANIZATION_NAME = "Entreprise de test";

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Seule la question s'affiche : les caractères tapés ne sont pas répétés à l'écran.
      const write = (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput.bind(rl);
      (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text: string) => {
        if (text.startsWith(question)) write(text);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

async function main() {
  const appUrl = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (!isLocalAppUrl(appUrl)) {
    console.error("Refusé : cet outil ne s'exécute que sur une installation locale (adresse localhost). Un compte de test avec l'abonnement maximal ne doit jamais exister sur un vrai serveur.");
    process.exit(1);
  }
  if (!process.stdin.isTTY) {
    console.error("Cet outil demande de taper le mot de passe au clavier : lancez-le dans un terminal interactif.");
    process.exit(1);
  }

  const email = (await ask("Courriel du compte de test : ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Ce courriel n'est pas valide.");
    process.exit(1);
  }
  const firstName = (await ask("Prénom [Test] : ")) || "Test";
  const lastName = (await ask("Nom [Entreprise] : ")) || "Entreprise";
  const password = await ask(`Mot de passe (${PASSWORD_MIN_LENGTH} caractères minimum, rien ne s'affiche) : `, true);
  const weakness = validatePasswordStrength(password);
  if (weakness) {
    console.error(weakness);
    process.exit(1);
  }
  if (password !== (await ask("Confirmer le mot de passe : ", true))) {
    console.error("Les deux mots de passe sont différents.");
    process.exit(1);
  }

  await connectDB();
  if (await User.findOne({ email })) {
    console.error("Un compte existe déjà avec ce courriel. Choisissez-en un autre.");
    process.exit(1);
  }

  const user = await createDemoUser({ email, password, firstName, lastName, role: UserRole.MANAGER, isActive: true, emailVerified: new Date() });
  const userId = String(user._id);
  let organizationId: mongoose.Types.ObjectId | null = null;
  try {
    const sectors = [...PROPERTY_SECTORS];
    const entitlements = entitlementsForSectors(sectors);
    const organization = await Organization.create({
      name: ORGANIZATION_NAME,
      countryCode: "CA",
      baseCurrency: "CAD",
      plan: "enterprise",
      enabledSectors: sectors,
      enabledModules: entitlements.map((entry) => entry.moduleId),
    });
    organizationId = organization._id as mongoose.Types.ObjectId;
    await OrganizationMember.create({ organizationId, userId, role: "org_admin", allowedSectors: sectors });
    await ModuleEntitlement.insertMany(entitlements.map(({ moduleId, source }) => ({ organizationId, moduleId, source, enabled: true })));
  } catch (error) {
    // Rien ne reste à moitié créé : on peut relancer avec le même courriel.
    if (organizationId) {
      await Promise.allSettled([
        OrganizationMember.deleteMany({ organizationId }),
        ModuleEntitlement.deleteMany({ organizationId }),
        Organization.deleteOne({ _id: organizationId }),
      ]);
    }
    await Promise.allSettled([removeSqlUser(userId), User.deleteOne({ _id: user._id })]);
    throw error;
  }

  console.log("");
  console.log(`Compte créé : ${email}`);
  console.log(`Organisation « ${ORGANIZATION_NAME} » : abonnement Entreprise, ${PROPERTY_SECTORS.length} secteurs ouverts (l'hôtellerie est expérimentale).`);
  console.log("Connectez-vous avec ce courriel et le mot de passe que vous venez de choisir.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Échec de la création du compte de test :", error instanceof Error ? error.message : error);
    process.exit(1);
  });
