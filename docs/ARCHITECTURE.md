# Spilno architecture

The [app entry point](../app/page.tsx) renders the [dashboard](../src/shell/dashboard.tsx). The [dashboard controller](../src/shell/use-dashboard-controller.ts) coordinates navigation, workspace data and user actions. Feature components render the current view. Domain functions handle decisions such as which lessons fall within a week and which deadlines match a filter.

## Module map

| Location                                            | Responsibility                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [app](../app) and [src/shell](../src/shell)         | Page entry points, navigation, workspace state and role-based menus                |
| [src/features](../src/features)                     | Schedule, subjects, deadlines, attendance, lecture notes and settings              |
| [src/domain](../src/domain)                         | Shared types and rules for dates, roles and academic records                       |
| [src/shared](../src/shared)                         | Forms, dialogs, reusable controls and the HTTP client                              |
| [worker](../worker) and [src/server](../src/server) | HTTP routing, authorization, commands, persistence and integrations                |
| [db](../db) and [drizzle](../drizzle)               | D1 schema and initial SQL migration                                                |
| [lecture_tools](../lecture_tools)                   | Optional local Python service for media processing and imports from external links |

## Workspace data and access

A **subject** groups the lessons in a course. A **lesson** is one scheduled meeting with its own date and time. A **deadline** can reference a lesson and still have a separate due date. A **revision** identifies a version of the group's shared data.

The [workspace endpoint](../src/server/routes/data.ts) determines the caller's role from the session. The [records repository](../src/server/repositories/records.ts) excludes attendance records, hidden Classroom assignments and name-matching rules from guest snapshots. If the client's role and revision both match the current snapshot, the server returns `unchanged: true` and access metadata. A role change triggers a fresh snapshot even when the revision stays the same.

D1 stores the shared records and their revision. R2 stores attachments and backup files. The [Classroom adapter](../src/server/integrations/classroom/deadlines.ts) converts course assignments to local deadlines. Its mapping rules can be tested with sample assignments without connecting a Google account.

## Saving an attendance mark

The register stores one absence per student and lesson. The Cyrillic letter **Н** indicates an absence. An empty cell means the student attended.

1. [AttendancePage](../src/features/attendance/attendance-page.tsx) displays the register. [useJournal](../src/features/attendance/use-journal.ts) keeps a local draft of unsaved edits.
2. [stageAttendance](../src/domain/attendance.ts) compares each edit with the saved mark. Toggling a cell back to its original value removes the edit from the draft.
3. Selecting **Зберегти** (Save) sends one `POST /api/change` request with the `attendance-batch` command, the draft entries and the current revision.
4. [changeRecords](../src/server/routes/records.ts) checks the revision and calls [planChange](../src/server/commands/index.ts). The [attendance handler](../src/server/commands/attendance.ts) checks enrollment on the lesson date, rejects cancelled lessons and duplicate entries, and verifies each previous mark. It returns the records to insert or delete.
5. The [repository](../src/server/repositories/records.ts) checks the revision again when applying the batch. On success, the client receives a fresh snapshot and clears the draft. A conflicting edit returns `409 Conflict`. The client refreshes the workspace and keeps the draft for review while the user retains editing rights.

The [attendance draft tests](../tests/unit/attendance-draft.test.mjs) cover local edits. The [integration tests](../tests/integration/http.mjs) exercise server permissions and persistence.

## Turning captions into timestamps

[useRecording](../src/features/lectures/use-recording.ts) accepts local files and processing results. [importLecture](../src/features/lectures/files.ts) validates the cue text and time ranges. The optional Python service runs separately, so the browser can still open existing captions and the server can continue serving group data when the service is offline.

[extractMoments](../src/features/lectures/moments.ts) identifies topics, definitions, questions and assignments, then removes duplicates and closely spaced timestamps. [MomentList](../src/features/lectures/moment-list.tsx) sends the selected start time to the player. Without a recording, users can still read or export the list. Editing the transcript recalculates the timestamps. See [Lecture processing](LECTURES.md) for the full workflow.

## Layout and navigation

The [layout switch](../src/shell/finish-switch.tsx) stores the selection in the browser. **Щоденник** (Planner) and **Компактно** (Compact) share the [planner overview](../src/features/overview/planner-overview.tsx). **Класика** (Classic) uses a sidebar. The [base stylesheet](../src/styles/01-foundation.css) defines light and dark color palettes. The application serves the Inter font locally.

The [schedule](../src/features/schedule/schedule-page.tsx) aligns seven days by time and defaults to a single day on phones. In the attendance register, **Дати й Excel** (Dates and Excel) expands the date filters and export controls on small screens. The selected date range stays visible when the controls collapse.

## Where to make changes

| Change                                       | Relevant modules                                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Add a page or change a menu                  | [Navigation](../src/shell/navigation.ts), [page router](../src/shell/page-router.tsx)                                                    |
| Change workspace loading or response parsing | [Workspace hook](../src/shell/use-workspace.ts), [API contract](../src/shared/api/workspace.ts)                                          |
| Adjust week boundaries or the current lesson | [Schedule queries](../src/features/schedule/schedule-query.ts), [planner tests](../tests/unit/planner.test.mjs)                          |
| Change deadline filters                      | [Deadline queries](../src/features/deadlines/deadline-query.ts)                                                                          |
| Link subject, lesson and time fields         | [Entity form](../src/shared/forms/entity-form.tsx), [form rules](../src/shared/forms/form-rules.ts)                                      |
| Change deletion warnings                     | [Removal logic](../src/shell/removal.ts)                                                                                                 |
| Review participant names                     | [Review dialog](../src/features/recognition/screenshot-attendance.tsx), [matching rules](../src/features/recognition/domain/review.ts)   |
| Change Classroom synchronization             | [Assignment mapping](../src/server/integrations/classroom/deadlines.ts), [synchronization](../src/server/integrations/classroom/sync.ts) |
| Update the planner layout                    | [Planner styles](../src/styles/planner), [campus illustration](../public/campus.svg)                                                     |
