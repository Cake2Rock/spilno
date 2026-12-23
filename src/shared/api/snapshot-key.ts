export const snapshotHeader = "X-Spilno-Snapshot";

export function snapshotKey(role: string, revision: number) {
  return role + ":" + revision;
}
