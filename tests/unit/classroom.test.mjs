import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classroomRoute,
  classroomDue,
  sourceTask,
  seal,
} from "../../src/server/integrations/classroom.ts";
test("UTC deadlines become Kyiv dates across midnight and summer time; private/no-due work is excluded", () => {
  const work = {
    id: "w",
    courseId: "c",
    state: "PUBLISHED",
    title: "Title",
    dueDate: { year: 2026, month: 11, day: 5 },
    dueTime: { hours: 22, minutes: 30 },
  };
  assert.deepEqual(classroomDue(work), { dueDate: "2026-11-06", dueTime: "00:30" });
  assert.deepEqual(classroomDue({ ...work, dueDate: { year: 2026, month: 7, day: 5 } }), {
    dueDate: "2026-07-06",
    dueTime: "01:30",
  });
  assert.equal(
    sourceTask({ ...work, assigneeMode: "INDIVIDUAL_STUDENTS" }, "s", "account", "id"),
    null,
  );
  assert.equal(sourceTask({ ...work, dueDate: undefined }, "s", "account", "id"), null);
  assert.equal(sourceTask({ ...work, state: "DRAFT" }, "s", "account", "id"), null);
});

class MemoryDB {
  values = new Map();
  prepare(sql) {
    let args = [];
    const db = this;
    return {
      bind(...v) {
        args = v;
        return this;
      },
      async first() {
        return db.values.has(args[0]) ? { value: db.values.get(args[0]) } : null;
      },
      async all() {
        return {
          results: [...db.values.keys()]
            .filter((k) => k.startsWith("classroomIgnore:"))
            .map((key) => ({ key })),
        };
      },
      async run() {
        let changes = 1;
        if (sql.includes("VALUES('classroomLock'")) {
          const old = JSON.parse(db.values.get("classroomLock") || "null");
          if (old && old.expires >= args[1]) changes = 0;
          else db.values.set("classroomLock", args[0]);
        } else if (sql.includes("key='classroomLock'")) {
          if (JSON.parse(db.values.get("classroomLock") || "null")?.token === args[0])
            db.values.delete("classroomLock");
          else changes = 0;
        } else if (sql.includes("key='classroomPending'")) {
          if (db.values.get("classroomPending") === args[0]) db.values.delete("classroomPending");
          else changes = 0;
        } else if (sql.startsWith("DELETE")) db.values.delete(args[0]);
        else db.values.set(args[0], args[1]);
        return { meta: { changes } };
      },
    };
  }
}
test("OAuth PKCE/state, encryption, pagination, mapping, idempotent sync, changes/deletions, ownership and public API", async () => {
  const env = {
    DB: new MemoryDB(),
    CLASSROOM_ENCRYPTION_KEY: "test-encryption-key-only",
    BACKUP_SERVICE_TOKEN: "test-service-only",
  };
  const data = {
    settings: {},
    subjects: [
      { id: "s", name: "Subject" },
      { id: "s2", name: "Second" },
    ],
    tasks: [],
    lessons: [],
    teachers: [],
    students: [],
    semesters: [],
    slots: [],
    attendance: [],
  };
  let revision = 1,
    workVersion = 1,
    withdrawn = false,
    expectedChallenge = "",
    exchanged = 0,
    coursePages = 0,
    refreshed = 0,
    googleDenied = false;
  let returnedScope =
    "https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.student-submissions.me.readonly";
  const adapter = {
    async admin(r) {
      if (r.headers.get("cookie") !== "admin-session")
        throw Object.assign(new Error("Увійдіть як староста"), { status: 401 });
    },
    async readSnapshot() {
      return { data: structuredClone(data), revision };
    },
    async mutate(_, rev, changes) {
      assert.equal(rev, revision);
      for (const c of changes) {
        data[c.kind] = data[c.kind].filter((v) => v.id !== (c.id || c.value.id));
        if (!c.remove) data[c.kind].push(structuredClone(c.value));
      }
      revision++;
    },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.href === "https://oauth2.googleapis.com/token") {
      if (options.body.get("grant_type") === "authorization_code") {
        const challenge = Buffer.from(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(options.body.get("code_verifier")),
          ),
        ).toString("base64url");
        assert.equal(challenge, expectedChallenge);
        exchanged++;
      } else refreshed++;
      return Response.json({
        access_token: "test-access-token",
        refresh_token: "test-refresh-token",
        expires_in: 3600,
        ...(returnedScope ? { scope: returnedScope } : {}),
      });
    }
    if (url.href.includes("userinfo"))
      return Response.json({ sub: "test-account", email: "test@example.com" });
    if (url.href.includes("/revoke")) return new Response("{}");
    assert.equal(options.headers.Authorization, "Bearer test-access-token");
    if (url.pathname === "/v1/courses") {
      coursePages++;
      return Response.json(
        url.searchParams.has("pageToken")
          ? { courses: [{ id: "c2", name: "Course Two" }] }
          : { courses: [{ id: "c", name: "Course" }], nextPageToken: "next" },
      );
    }
    if (url.pathname.endsWith("/courseWork") && googleDenied)
      return new Response("{}", { status: 403 });
    if (url.pathname.endsWith("/courseWork"))
      return Response.json({
        courseWork: withdrawn
          ? []
          : [
              {
                id: "w",
                title: "Teacher " + workVersion,
                description: "Description",
                updateTime: "version" + workVersion,
                state: "PUBLISHED",
                dueDate: { year: 2026, month: 11, day: 5 },
                dueTime: { hours: 22, minutes: 30 },
                alternateLink: "https://classroom.google.com/c/c/a/w",
                materials: [{ link: { title: "File", url: "https://example.com/file" } }],
              },
              { id: "private", state: "PUBLISHED", assigneeMode: "INDIVIDUAL_STUDENTS" },
              { id: "no-date", state: "PUBLISHED" },
            ],
      });
    throw new Error("Unexpected URL " + url.href);
  };
  async function call(action, body, auth = "admin-session", method) {
    const response = await classroomRoute(
      new Request("https://demo.example.test/api/classroom/" + action, {
        method: method || (body === undefined ? "GET" : "POST"),
        headers: {
          cookie: auth,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
      adapter,
    );
    return { response, body: response.status === 302 ? null : await response.json() };
  }
  try {
    for (const action of [
      "status",
      "courses",
      "connect",
      "config",
      "mappings",
      "disconnect",
      "sync",
      "schedule",
    ])
      assert.equal(
        (await call(action, action === "status" || action === "courses" ? undefined : {}, ""))
          .response.status,
        401,
      );
    assert.ok(!env.DB.values.has("classroomError"));
    const config = await call("config", {
      clientId: "123-test.apps.googleusercontent.com",
      clientSecret: "test-client-secret",
    });
    assert.equal(config.response.status, 200);
    assert.ok(!env.DB.values.get("classroomConfig").includes("test-client-secret"));
    assert.ok(!JSON.stringify((await call("status")).body).includes("test-client-secret"));
    const connect = await call("connect", {}),
      target = new URL(connect.body.url),
      state = target.searchParams.get("state");
    expectedChallenge = target.searchParams.get("code_challenge");
    assert.equal(target.origin, "https://accounts.google.com");
    assert.equal(target.searchParams.get("access_type"), "offline");
    assert.match(connect.response.headers.get("set-cookie"), /SameSite=Lax/);
    assert.equal(
      (await call("callback?state=" + state + "&code=bad", undefined, "")).response.status,
      403,
    );
    const callbackCookie = "spilno_classroom_oauth=" + state;
    assert.equal(
      (await call("callback?state=" + state + "&code=valid", undefined, callbackCookie)).response
        .status,
      302,
    );
    assert.equal(exchanged, 1);
    assert.equal(
      (await call("callback?state=" + state + "&code=valid", undefined, callbackCookie)).response
        .status,
      403,
    );
    assert.ok(!env.DB.values.get("classroomAccount").includes("test-refresh-token"));
    const status = (await call("status")).body;
    assert.equal(status.connected, true);
    assert.equal(status.email, "test@example.com");
    assert.ok(!JSON.stringify(status).includes("test-access-token"));
    returnedScope = "";
    const reconnect = await call("connect", {}),
      reconnectUrl = new URL(reconnect.body.url);
    expectedChallenge = reconnectUrl.searchParams.get("code_challenge");
    const reconnectState = reconnectUrl.searchParams.get("state");
    assert.equal(
      (
        await call(
          "callback?state=" + reconnectState + "&code=valid",
          undefined,
          "spilno_classroom_oauth=" + reconnectState,
        )
      ).response.status,
      302,
    );
    assert.equal((await call("status")).body.error, null);
    coursePages = 0;
    assert.equal((await call("courses")).body.courses.length, 2);
    assert.equal(coursePages, 2);
    assert.equal(
      (
        await call("mappings", {
          enabled: true,
          mappings: [{ courseId: "foreign", subjectId: "s" }],
        })
      ).response.status,
      400,
    );
    assert.equal(
      (await call("mappings", { enabled: true, mappings: [{ courseId: "c", subjectId: "s" }] }))
        .response.status,
      200,
    );
    const initialSync = await call("sync", {});
    assert.equal(initialSync.response.status, 200, JSON.stringify(initialSync.body));
    assert.equal(initialSync.body.created, 1);
    assert.equal(data.tasks.length, 1);
    assert.equal(data.tasks[0].dueDate, "2026-11-06");
    assert.equal(data.tasks[0].dueTime, "00:30");
    const taskId = data.tasks[0].id,
      rev = revision;
    assert.equal((await call("sync", {})).body.created, 0);
    assert.equal(revision, rev);
    data.tasks[0].title = "Local edit";
    await call("sync", {});
    assert.equal(data.tasks[0].title, "Local edit");
    workVersion++;
    assert.equal((await call("sync", {})).body.updated, 1);
    assert.equal(data.tasks[0].title, "Teacher 2");
    const publicResult = await call("deadlines", undefined, "");
    assert.equal(publicResult.body.deadlines.length, 1);
    assert.equal(publicResult.response.headers.get("access-control-allow-origin"), "*");
    env.DB.values.set(
      "classroomAccount",
      JSON.stringify(
        await seal(env, {
          accessToken: "expired",
          refreshToken: "test-refresh-token",
          expiresAt: 0,
          accountKey: data.tasks[0].classroomSource.account,
          email: "test@example.com",
        }),
      ),
    );
    await call("sync", {});
    assert.equal(refreshed, 1);
    const beforeError = structuredClone(data.tasks),
      errorRevision = revision;
    googleDenied = true;
    assert.equal((await call("sync", {})).response.status, 403);
    assert.deepEqual(data.tasks, beforeError);
    assert.equal(revision, errorRevision);
    assert.ok(env.DB.values.has("classroomError"));
    googleDenied = false;
    await call("sync", {});
    assert.ok(!env.DB.values.has("classroomError"));
    env.DB.values.set(
      "classroomLock",
      JSON.stringify({ token: "other-run", expires: Date.now() + 60000 }),
    );
    assert.equal((await call("sync", {})).response.status, 409);
    assert.ok(env.DB.values.has("classroomLock"));
    env.DB.values.delete("classroomLock");
    withdrawn = true;
    assert.equal((await call("sync", {})).body.hidden, 1);
    assert.equal((await call("deadlines", undefined, "")).body.deadlines.length, 0);
    withdrawn = false;
    await call("sync", {});
    assert.equal(data.tasks.length, 1);
    env.DB.values.set("classroomIgnore:" + taskId, "1");
    data.tasks = [];
    await call("sync", {});
    assert.equal(data.tasks.length, 0);
    const callbackConnect = await call("connect", {});
    assert.equal(callbackConnect.response.status, 200);
    assert.equal((await call("disconnect", {})).response.status, 200);
    assert.equal((await call("status")).body.connected, false);
    googleDenied = true;
    const deniedConnect = await call("connect", {}),
      deniedUrl = new URL(deniedConnect.body.url);
    expectedChallenge = deniedUrl.searchParams.get("code_challenge");
    const deniedState = deniedUrl.searchParams.get("state");
    await call(
      "callback?state=" + deniedState + "&code=valid",
      undefined,
      "spilno_classroom_oauth=" + deniedState,
    );
    const deniedStatus = (await call("status")).body;
    assert.equal(deniedStatus.connected, false);
    assert.match(deniedStatus.error, /Google/);
    googleDenied = false;
    const idle = await classroomRoute(
      new Request("https://demo.example.test/api/classroom/sync", {
        method: "POST",
        headers: { "X-Spilno-Backup-Token": "test-service-only" },
      }),
      env,
      adapter,
    );
    assert.equal((await idle.json()).skipped, true);
    assert.ok(!env.DB.values.has("classroomLock"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
