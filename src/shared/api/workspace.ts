import { kinds, type Data } from "../../domain/models.ts";
import { snapshotHeader, snapshotKey } from "./snapshot-key.ts";
import { api } from "./client.ts";

export type Snapshot = { data: Data; revision: number };
export type WorkspaceSnapshot = Snapshot & {
  role: "visitor" | "admin" | "owner";
  setupRequired: boolean;
  journalAllowed: boolean;
  ownerLinked: boolean;
  backupSchedule: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasCollections(data: unknown): data is Data {
  return (
    isRecord(data) && isRecord(data.settings) && kinds.every((key) => Array.isArray(data[key]))
  );
}

export function readWorkspace(value: unknown, previous?: WorkspaceSnapshot): WorkspaceSnapshot {
  if (!isRecord(value)) throw new Error("Некоректні дані групи.");
  const { revision, role, journalAllowed, setupRequired, ownerLinked, backupSchedule } = value;
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    (role !== "visitor" && role !== "admin" && role !== "owner") ||
    typeof journalAllowed !== "boolean" ||
    typeof setupRequired !== "boolean" ||
    typeof ownerLinked !== "boolean" ||
    (backupSchedule !== null && typeof backupSchedule !== "string")
  ) {
    throw new Error("Некоректні дані сеансу.");
  }
  const canReuse =
    value.unchanged === true &&
    previous?.role === role &&
    previous.revision === revision &&
    previous.journalAllowed === journalAllowed;
  const data = canReuse ? previous.data : value.data;
  if (!hasCollections(data)) throw new Error("Некоректні дані групи.");
  return { data, revision, role, journalAllowed, setupRequired, ownerLinked, backupSchedule };
}

export async function fetchWorkspace(previous?: WorkspaceSnapshot): Promise<WorkspaceSnapshot> {
  const headers = previous
    ? { [snapshotHeader]: snapshotKey(previous.role, previous.revision) }
    : undefined;
  return readWorkspace(await api("data", undefined, { headers }), previous);
}

export function responseStatus(error: unknown) {
  if (error instanceof Error && "status" in error && typeof error.status === "number")
    return error.status;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Не вдалося виконати дію";
}

export function mergeSnapshot(current: WorkspaceSnapshot | null, incoming: WorkspaceSnapshot) {
  // A role change replaces the whole snapshot, including access to the journal.
  if (current && current.role === incoming.role && current.revision > incoming.revision)
    return current;
  return incoming;
}
