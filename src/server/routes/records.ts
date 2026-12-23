import { planChange } from "../commands/index.ts";
import type { ChangeBody } from "../commands/types.ts";
import type { RequestContext } from "../http/context";
import { json, revisionConflict } from "../http/response.ts";
import { mutate, readSnapshot } from "../repositories/records.ts";
import { snapshot } from "../services/backups.ts";
export async function changeRecords({ request, env }: RequestContext) {
  const b = (await request.json()) as ChangeBody;
  const { data, revision } = await readSnapshot(env);
  if (Number(b.revision) !== revision) throw revisionConflict();
  const { changes, settings } = planChange(b, data);
  if (b.action === "clear-demo") await snapshot(env, "safety");
  const ignored =
    b.action === "delete"
      ? changes
          .filter((c) => c.kind === "tasks" && c.remove)
          .filter((c) => data.tasks.find((t) => t.id === c.id)?.classroomSource)
          .map((c) => ({ key: "classroomIgnore:" + c.id, value: "1" }))
      : [];
  await mutate(env, revision, changes, settings, ignored);
  if (b.action === "attendance-batch") return json({ ok: true, ...(await readSnapshot(env)) });
  return json({ ok: true });
}
