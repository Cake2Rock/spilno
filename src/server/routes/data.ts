import { canManage } from "../../domain/access.ts";
import type { RequestContext } from "../http/context";
import { json } from "../http/response.ts";
import { db } from "../repositories/database.ts";
import { meta } from "../repositories/metadata.ts";
import { readSnapshot } from "../repositories/records.ts";
import { session } from "../security/session.ts";
import { snapshotHeader, snapshotKey } from "../../shared/api/snapshot-key.ts";

export async function getData({ request, env }: RequestContext) {
  const role = (await session(request, env))?.role ?? "visitor";
  const journalAllowed = canManage(role);
  const known = request.headers.get(snapshotHeader);
  const [account, schedule, revision] = await Promise.all([
    db(env)
      .prepare(
        "SELECT EXISTS(SELECT 1 FROM accounts WHERE id='admin') AS admin, EXISTS(SELECT 1 FROM accounts WHERE id='owner') AS owner",
      )
      .first<{ admin: number; owner: number }>(),
    journalAllowed ? meta(env, "backupSchedule") : null,
    known ? meta(env, "revision") : null,
  ]);
  const access = {
    role,
    journalAllowed,
    setupRequired: !account?.admin,
    ownerLinked: !!account?.owner,
    backupSchedule: schedule || null,
  };

  // The server decides the role from the session even when the revision matches.
  if (revision && known === snapshotKey(role, Number(revision))) {
    return json({ ...access, revision: Number(revision), unchanged: true });
  }
  const snapshot = await readSnapshot(env, journalAllowed ? "full" : "visitor");
  snapshot.data.settings.groupCodeRequired = false;
  return json({ ...access, ...snapshot });
}
