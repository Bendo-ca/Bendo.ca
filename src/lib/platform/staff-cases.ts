import "server-only";
import connectDB from "@/lib/mongodb";
import type { StaffRole } from "./hq-access";

export const caseLabels = {
  platform_admin: ["Organization reviews", "Examens des organisations"],
  finance_admin: ["Billing reviews", "Examens de facturation"],
  support_admin: ["Support cases", "Demandes de soutien"],
  engineering_admin: ["Service incidents", "Incidents de service"],
} satisfies Record<StaffRole, [string, string]>;

type StaffCase = {
  role: StaffRole;
  subject: string;
  openedBy: string;
  openedAt: Date;
  resolvedBy?: string;
  resolvedAt?: Date;
  resolution?: string;
};

export async function caseStore() {
  const db = await connectDB();
  if (!db) throw new Error("HQ unavailable");
  return db.connection.collection<StaffCase>("hq_staff_cases");
}
