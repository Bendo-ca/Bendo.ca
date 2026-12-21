import { type ResultSetHeader, type RowDataPacket } from "mysql2/promise";

import { getMySqlPool } from "./mysql";

export interface SessionUserRow extends RowDataPacket {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  role?: string | null;
  avatar?: string | null;
}

export interface SessionRow extends RowDataPacket {
  id: string;
  userId: string;
  sessionToken: string;
  deviceType: "desktop" | "mobile" | "tablet" | "unknown";
  browser: string;
  os: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  lastActivity: Date | string;
  expiresAt: Date | string;
  isRevoked: number | boolean;
  revokedAt?: Date | string | null;
  revokedBy?: string | null;
  revokedReason?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface SessionListRow extends SessionRow {
  userFirstName?: string | null;
  userLastName?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  userAvatar?: string | null;
}

function buildSessionFilters(filters: {
  userId?: string | null;
  deviceType?: string | null;
  status?: string | null;
  activeThresholdMs: number;
}) {
  const clauses = ["s.expiresAt > NOW()"];
  const params: any[] = [];

  if (filters.userId) {
    clauses.push("s.userId = ?");
    params.push(filters.userId);
  }

  if (filters.deviceType) {
    clauses.push("s.deviceType = ?");
    params.push(filters.deviceType);
  }

  if (filters.status === "active") {
    clauses.push("s.updatedAt >= (NOW() - INTERVAL ? MICROSECOND)");
    params.push(filters.activeThresholdMs * 1000);
  } else if (filters.status === "idle") {
    clauses.push("s.updatedAt < (NOW() - INTERVAL ? MICROSECOND)");
    params.push(filters.activeThresholdMs * 1000);
  }

  return {
    whereSql: clauses.join(" AND "),
    params,
  };
}

export async function listSessions(params: {
  page: number;
  limit: number;
  userId?: string | null;
  deviceType?: string | null;
  status?: string | null;
  activeThresholdMs: number;
}) {
  // MySQL 8 refuse LIMIT/OFFSET en paramètres d'une requête préparée
  // (« Incorrect arguments to mysqld_stmt_execute »), contrairement à MariaDB.
  // Les deux valeurs sont donc réduites à des entiers bornés avant insertion.
  const limit = Math.min(Math.max(Math.trunc(params.limit) || 12, 1), 100);
  const offset = (Math.max(Math.trunc(params.page) || 1, 1) - 1) * limit;
  const baseFilters = buildSessionFilters(params);

  const activeFilters = buildSessionFilters({
    ...params,
    status: "active",
  });
  const idleFilters = buildSessionFilters({
    ...params,
    status: "idle",
  });

  const pool = getMySqlPool();
  const [sessionsRows] = await pool.execute<SessionListRow[]>(
    `
      SELECT
        s.*,
        u.firstName AS userFirstName,
        u.lastName AS userLastName,
        u.email AS userEmail,
        u.role AS userRole,
        u.avatar AS userAvatar
      FROM sessions s
      LEFT JOIN users u ON u.id = s.userId
      WHERE ${baseFilters.whereSql}
      ORDER BY s.updatedAt DESC
      LIMIT ${limit} OFFSET ${offset}
    `,
    baseFilters.params,
  );

  const [totalRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM sessions s WHERE ${baseFilters.whereSql}`,
    baseFilters.params,
  );
  const [activeRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM sessions s WHERE ${activeFilters.whereSql}`,
    activeFilters.params,
  );
  const [idleRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS count FROM sessions s WHERE ${idleFilters.whereSql}`,
    idleFilters.params,
  );

  return {
    sessions: sessionsRows,
    totalCount: Number(totalRows[0]?.count ?? 0),
    activeCount: Number(activeRows[0]?.count ?? 0),
    idleCount: Number(idleRows[0]?.count ?? 0),
  };
}

export async function getSessionById(sessionId: string) {
  const [rows] = await getMySqlPool().execute<SessionListRow[]>(
    `
      SELECT
        s.*,
        u.firstName AS userFirstName,
        u.lastName AS userLastName,
        u.email AS userEmail,
        u.role AS userRole,
        u.avatar AS userAvatar
      FROM sessions s
      LEFT JOIN users u ON u.id = s.userId
      WHERE s.id = ?
      LIMIT 1
    `,
    [sessionId],
  );
  return rows[0] ?? null;
}

export async function deleteSessionsByIds(sessionIds: string[]): Promise<number> {
  if (sessionIds.length === 0) {
    return 0;
  }

  const placeholders = sessionIds.map(() => "?").join(", ");
  const [result] = await getMySqlPool().execute<ResultSetHeader>(
    `DELETE FROM sessions WHERE id IN (${placeholders})`,
    sessionIds,
  );
  return Number(result.affectedRows ?? 0);
}

export async function deleteSessionsByUserId(userId: string): Promise<number> {
  const [result] = await getMySqlPool().execute<ResultSetHeader>(
    "DELETE FROM sessions WHERE userId = ?",
    [userId],
  );
  return Number(result.affectedRows ?? 0);
}
