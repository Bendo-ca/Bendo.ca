/** Persisted onboarding stages. Completion requires independently verified billing. */
export const ONBOARDING_STEPS = ["organization", "industries", "portfolio", "subscription", "import", "complete"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type OnboardingProgress = {
  organizationComplete: boolean;
  industries: readonly string[];
  portfolioComplete: boolean;
  subscriptionAuthorized: boolean;
  importComplete: boolean;
};

/** Derive the first incomplete stage on the server; never trust a submitted step. */
export function nextOnboardingStep(progress: OnboardingProgress): OnboardingStep {
  if (!progress.organizationComplete) return "organization";
  if (!progress.industries.includes("residential")) return "industries";
  if (!progress.portfolioComplete) return "portfolio";
  if (!progress.subscriptionAuthorized) return "subscription";
  if (!progress.importComplete) return "import";
  return "complete";
}
