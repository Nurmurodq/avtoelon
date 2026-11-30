import "server-only";

import { db, type DbExecutor } from "@/db";
import { adminAuditLogs } from "@/db/schema";
import { getClientIp, getUserAgent } from "@/server/request";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  metadata?: Record<string, unknown>;
};

/** Appends an immutable entry to the administrator audit log. */
export async function logAudit(entry: AuditEntry, executor: DbExecutor = db): Promise<void> {
  let ip: string | null = null;
  let userAgent: string | null = null;
  try {
    ip = await getClientIp();
    userAgent = await getUserAgent();
  } catch {
    // outside a request (cron) — no request metadata
  }
  await executor.insert(adminAuditLogs).values({
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId === undefined || entry.entityId === null ? null : String(entry.entityId),
    metadata: entry.metadata ?? {},
    ip,
    userAgent: userAgent?.slice(0, 300) ?? null,
  });
}
