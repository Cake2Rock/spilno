import { validateEntity, type Data, type Entity } from "../../../domain/index.ts";
import type { RecordChange } from "../../commands/types.ts";
import { HttpError } from "../../http/response.ts";
import { meta } from "../../repositories/metadata.ts";
import type { Env } from "../../types.ts";
import { sourceTask } from "./deadlines.ts";
import { MAX_ITEMS, publishedWork, syncDeadline } from "./google.ts";
import { connectedAccount } from "./oauth.ts";
import { hash } from "./secrets.ts";
import { erase, ignoredTasks, settings, write } from "./store.ts";
import type { ClassroomAdapter, CourseMapping, CourseWork } from "./types.ts";

type CourseInput = {
  accountKey: string;
  mapping: CourseMapping;
  data: Data;
  works: CourseWork[];
  ignored: ReadonlySet<string>;
};

function unchanged(previous: Entity, task: Entity) {
  const source = previous.classroomSource;
  return (
    source?.account === task.classroomSource.account &&
    source.updateTime === task.classroomSource.updateTime &&
    previous.subjectId === task.subjectId &&
    !source.hidden
  );
}

// Calculate a complete course diff before writing anything to the database.
export async function planCourse({ accountKey, mapping, data, works, ignored }: CourseInput) {
  const byId = new Map(data.tasks.map((task) => [task.id, task]));
  const seen = new Set<string>();
  const changes: RecordChange[] = [];
  let created = 0,
    updated = 0,
    skipped = 0,
    hidden = 0;
  for (const work of works) {
    const id = "gc_" + (await hash(mapping.courseId + ":" + work.id)).slice(0, 32);
    const previous = byId.get(id);
    const task = ignored.has(id)
      ? null
      : sourceTask(
          { ...work, courseId: mapping.courseId },
          mapping.subjectId,
          accountKey,
          id,
          previous,
        );
    if (!task) {
      skipped++;
      continue;
    }
    seen.add(id);
    // Keep local edits until the teacher changes the source or the mapping changes.
    if (previous && unchanged(previous, task)) continue;
    validateEntity("tasks", task, data);
    changes.push({ kind: "tasks", value: task });
    previous ? updated++ : created++;
  }
  for (const task of data.tasks) {
    const source = task.classroomSource;
    if (source?.account !== accountKey || source.courseId !== mapping.courseId) continue;
    if (source.hidden || seen.has(task.id) || ignored.has(task.id)) continue;
    changes.push({
      kind: "tasks",
      value: { ...task, classroomSource: { ...source, hidden: true } },
    });
    hidden++;
  }
  return { changes, created, updated, hidden, skipped };
}

export async function sync(env: Env, adapter: ClassroomAdapter, force: boolean) {
  const config = await settings(env);
  if (!(await meta(env, "classroomAccount")) || (!force && !config.enabled))
    return { skipped: true, reason: "not_connected_or_disabled" };
  const mappings = config.mappings.filter((mapping) => mapping.subjectId);
  if (!mappings.length) return { skipped: true, reason: "no_mappings" };
  const account = await connectedAccount(env);
  const deadline = syncDeadline();
  const { data, revision } = await adapter.readSnapshot(env);
  const ignored = await ignoredTasks(env);
  const changes: RecordChange[] = [];
  const counts = { created: 0, updated: 0, hidden: 0, skipped: 0 };
  let total = 0;
  for (const mapping of mappings) {
    if (!data.subjects.some((subject) => subject.id === mapping.subjectId))
      throw new HttpError("Предмет із прив’язки видалено. Оновіть налаштування Classroom.");
    const works = await publishedWork(account, mapping.courseId, deadline);
    total += works.length;
    if (total > MAX_ITEMS)
      throw new HttpError("Забагато завдань: зменште кількість прив’язаних курсів");
    const plan = await planCourse({
      accountKey: account.accountKey,
      mapping,
      data,
      works,
      ignored,
    });
    changes.push(...plan.changes);
    counts.created += plan.created;
    counts.updated += plan.updated;
    counts.hidden += plan.hidden;
    counts.skipped += plan.skipped;
  }
  if (changes.length) await adapter.mutate(env, revision, changes);
  const result = { at: new Date().toISOString(), ...counts };
  await write(env, "classroomLastSync", result);
  await erase(env, "classroomError");
  return result;
}
