/**
 * PropertyPro - Global Display/Branding Owner (server-side)
 *
 * Display & branding is ONE app-wide setting managed by admins. Every reader
 * (in-app settings UI, login page, PWA manifest, favicon, emails, invoice &
 * receipt PDFs) must resolve the SAME owner so branding never diverges between
 * surfaces or between accounts.
 *
 * The owner is the oldest active admin resolved by ACCESS PROFILE, so custom
 * roles that carry admin-level access also qualify (not just the literal
 * `UserRole.ADMIN`). Returns null only when no active admin exists (e.g. a
 * fresh install), letting callers fall back to sane defaults.
 */

import connectDB from "@/lib/mongodb";
import { User } from "@/models";
import { resolveAccessProfile } from "@/lib/server-permissions";
import mongoose from "mongoose";
import { mysqlQuery } from "@/lib/mysql";
import type { RowDataPacket } from "mysql2/promise";

export async function resolveGlobalDisplayOwnerId(): Promise<string | null> {
  try {
    await connectDB();

    if (mongoose.connection.readyState === 1) {
      const activeUsers = await User.find({ isActive: true })
        .select("_id role createdAt")
        .sort({ createdAt: 1 })
        .lean();

      for (const activeUser of activeUsers as Array<{
        _id: { toString(): string };
        role?: string;
      }>) {
        const accessProfile = await resolveAccessProfile(activeUser.role);
        if (accessProfile.isAdmin) {
          return activeUser._id.toString();
        }
      }
    } else {
      const rows = await mysqlQuery<RowDataPacket[]>(
        "SELECT id FROM users WHERE isActive = 1 ORDER BY createdAt ASC LIMIT 1"
      );
      if (Array.isArray(rows) && rows.length > 0) {
        return rows[0].id;
      }
    }
  } catch (error) {
    // Silent fallback
  }

  return null;
}
