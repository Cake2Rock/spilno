# Spilno

Spilno is a university group planner with a seven-day timetable, assignment deadlines, an attendance register and a lecture viewer. The group shares academic records. Each student can work with recordings and notes locally. The application interface is in Ukrainian.

## Architecture

The web application is a TypeScript modular monolith. Vinext and Vite build the React interface and the HTTP API for a single [Cloudflare Worker](worker/index.ts). A separate Python process handles media on the user's computer. The timetable, register and subtitle reader work independently of that process.

```text
Browser · React
├── /api/* ────────── Worker · TypeScript
│                     ├── D1 · records, accounts, sessions and revisions
│                     ├── R2 · attachments, exports and backups
│                     └── Google Classroom · coursework import
└── 127.0.0.1:8898 ── Local Python service
                      ├── FFmpeg · audio and video frames
                      ├── sherpa-onnx · speech recognition
                      └── Tesseract · slide text
```

### Module boundaries

| Path                                  | Responsibility                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| [app](app) and [src/shell](src/shell) | Page entry points, navigation, workspace state and the active semester                 |
| [src/features](src/features)          | Screens, hooks and queries for each feature                                            |
| [src/domain](src/domain)              | Calendar calculations, attendance rules and validation shared by the client and server |
| [src/shared](src/shared)              | Reusable UI components, forms, dialogs and API contracts                               |
| [src/server](src/server)              | HTTP routes, session checks, commands, repositories and external integrations          |
| [db](db) and [drizzle](drizzle)       | Database schema and SQL migration                                                      |
| [lecture_tools](lecture_tools)        | Local media processing and importing recordings or captions by URL                     |

### Data model

A subject groups lessons. Each lesson has an ID, date and time range, so two meetings of the same subject on the same day have distinct attendance records. A deadline may reference a lesson while retaining its own due date and time. The calendar uses `Europe/Kyiv`.

The [D1 schema](db/schema.ts) stores academic entities as JSON in the `records` table. A unique index on `(kind, id)` prevents duplicate entities. The `meta` table holds workspace settings and the current revision. Accounts, sessions, login attempts and backup metadata have separate tables. File contents live in R2.

### How an attendance edit reaches the database

An empty cell means present. The register stores only absences, marked with the Ukrainian letter **Н**.

1. [The journal hook](src/features/attendance/use-journal.ts) updates a local draft. Reverting a cell removes its pending change.
2. Saving sends one `POST /api/change` request containing the draft and the revision the user edited.
3. [The command handler](src/server/commands/attendance.ts) validates enrollment on the lesson date, rejects cancelled lessons and duplicate entries, and checks the previous mark.
4. [The repository](src/server/repositories/records.ts) applies the batch and advances the revision. A stale revision returns `409 Conflict`. The client keeps the draft for review.

Example request body for one absence, with illustrative IDs and revision number.

```json
{
  "action": "attendance-batch",
  "revision": 12,
  "entries": [
    {
      "lessonId": "lesson-1",
      "studentId": "student-3",
      "previous": "present",
      "status": "absent"
    }
  ]
}
```

On subsequent reads, the client sends its last known role and revision in `X-Spilno-Snapshot`. The server resolves the role from the session. When both values still match, it returns `unchanged: true` and skips the full dataset. A role change forces a fresh response even if the revision is unchanged.

## HTTP API and access control

| Endpoint                       | Purpose                                            | Access                        |
| ------------------------------ | -------------------------------------------------- | ----------------------------- |
| `GET /api/data`                | Read a role-specific workspace snapshot            | All users                     |
| `POST /api/change`             | Apply a command to the workspace                   | Group representative or owner |
| `POST /api/task-save`          | Save an assignment and its attachments             | Group representative or owner |
| `GET /api/export`              | Export attendance to Excel, one sheet per subject  | Group representative or owner |
| `GET /api/classroom/deadlines` | Read visible deadlines imported from Classroom     | All users                     |
| `GET /api/analytics`           | Read daily visits and page views                   | Owner                         |
| `POST /api/maintenance`        | Run maintenance tasks or issue an owner invitation | Service token                 |

The [server](src/server/http/router.ts) enforces access controls. Guest responses exclude attendance, name-matching rules and hidden Classroom assignments. The group representative manages academic records. The owner also has access to usage statistics.

[Classroom synchronization](src/server/integrations/classroom/sync.ts) maps each course to a local subject. The course ID and coursework ID identify an imported assignment across syncs. The importer skips unpublished work, individual assignments and items without a due date and time.

[Backups](src/server/services/backups.ts) store a compressed JSON snapshot in R2. Attachments are separate objects. The Drive export prepares an archive manifest, records, a spreadsheet and attachment files for an external uploader. Recurring backups and Classroom synchronization require an external scheduler.

## Lecture processing

The Python service extracts 16 kHz mono audio, splits it at pauses and runs two CTC speech recognizers. [Alignment](lecture_tools/alignment.py) compares word timings and phrase coverage. [Slide processing](lecture_tools/slides.py) extracts text from video frames.

In the browser, [chapter selection](src/features/lectures/moments.ts) identifies topic changes, definitions, questions and assignments. It removes repeated or closely spaced candidates and returns up to ten timestamps. [Note extraction](src/features/lectures/notes.ts) ranks source passages with TF-IDF, cosine similarity and TextRank.

YouTube import requires accessible captions. Google Drive import requires a directly downloadable media file. Users can save transcripts, slides and timestamps as a JSON project and reopen it with the original recording. The group database does not store lecture projects.

## Local setup

Use Node.js 22.15 or later and npm. The project has been tested with Node.js 24. On Windows, run [start-demo.cmd](start-demo.cmd) or use the following commands from the repository root.

```sh
npm ci
npm run demo
```

Open [the local app](http://127.0.0.1:8897/). Wrangler runs D1 and R2 locally. The first request creates a [sample group](src/fixtures/demo-data.ts). Data persists under `.wrangler/state`. To restart an existing build, run `npm start`.

- **Group representative.** Select “Створити профіль” (Create profile) and enter the `INITIAL_SETUP_KEY` value from `.dev.vars`. The launcher creates this file from [the local example](.dev.vars.example) if it is missing.
- **Owner.** A service operator can request a single-use invitation with the `owner-invite` action on `POST /api/maintenance`. Pass `BACKUP_SERVICE_TOKEN` in the `X-Spilno-Backup-Token` header. The invitation expires after 30 minutes.
- **Classroom.** Configure Google OAuth credentials and a separate `CLASSROOM_ENCRYPTION_KEY` to enable synchronization. Keep local credentials out of version control.

### Try the lecture viewer

Open [Конспект (Lecture notes)](http://127.0.0.1:8897/#lectures), import [memory.vtt](examples/memory.vtt), then attach [memory.webm](examples/memory.webm). Select `00:00:35` to jump to the homework slide. The sample is a silent 42-second exercise with timed captions. It works without Python.

To process recordings or import from URLs, install 64-bit Python 3.12. Stop the demo with Ctrl+C and run the commands below. The first setup downloads Python dependencies and approximately 690 MB of models.

```sh
npm run lectures:setup
npm start
```

## Checks

```sh
npm run check
npm run build
npm run test:integration
```

The first command checks types, unit tests and formatting. The HTTP tests run the compiled application on a separate port with a temporary database. After installing the lecture module, run `npm run lectures:test` for the Python suite. [GitHub Actions](.github/workflows/check.yml) runs the web and Python checks independently.

## Technical documentation

- [Architecture and module guide](docs/ARCHITECTURE.md)
- [Lecture processing and algorithm details](docs/LECTURES.md)
- [Refactoring history](docs/REFACTORING.md) and [performance measurements](docs/OPTIMIZATION.md)
- [Browser OCR dependencies](public/ocr-ppv5/SOURCES.md) and [name vocabulary](public/ocr-v7/SOURCES.md)
