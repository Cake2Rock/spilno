# Performance and test isolation

## Benchmarks

After installing dependencies, run `npm run benchmark`. The [benchmark script](../scripts/benchmark.mjs) creates its data in memory, checks that repeated runs return the same result and reports the median of 11 timed samples.

These historical results were recorded on Windows with Node.js 24.11.1 during the attendance optimization work, before the lecture notes feature was added.

| Operation                                                   |   Before |   After | Checksum |
| ----------------------------------------------------------- | -------: | ------: | -------: |
| Match 1,000 deadlines to 2,000 classes                      |  8.45 ms | 1.09 ms |    6,500 |
| Format 300 date labels                                      | 18.80 ms | 0.43 ms |    2,700 |
| Look up attendance and calculate row totals for 9,600 cells | 83.42 ms | 0.38 ms |    3,840 |

The timings cover in-memory computation. Browser rendering and network latency are outside the measurement. The first two checksums sum the lengths of the resolved subject names and date labels, respectively. The [attendance benchmark](../scripts/bench-attendance.mjs) adds the number of visible absences to the sum of row totals. It includes the cost of building the index. Timings vary by machine, so the checks enforce consistent results without a fixed time limit.

## Data processing

- **Attendance.** [indexAbsences](../src/domain/attendance.ts) builds a set of missed class IDs for each student in one pass. The register and [Excel export](../src/server/services/journal-export.ts) share this rule. The [server](../src/server/commands/attendance.ts) applies the same validation to individual and batch edits. Long names wrap on narrow screens to leave room for attendance cells.
- **Schedule.** [buildWeekGrid](../src/features/schedule/schedule-query.ts) groups classes by start time, end time and date. This preserves empty slots, simultaneous classes and exams with custom durations.
- **Deadlines.** [selectDeadlines](../src/features/deadlines/deadline-query.ts) looks up classes by ID and counts linked assignments. It excludes hidden Classroom assignments from both the list and the counts.
- **Search.** The [search index](../src/shared/dialogs/search-index.ts) is built when the dialog opens and refreshed when the underlying data changes. Typing updates only the dialog. Matching stops after 25 results. The application reuses Ukrainian date formatters.

## Loading and synchronization

The [page router](../src/shell/page-router.tsx) loads management views after checking access. Dialog code loads on first use. At the time of the optimization, the uncompressed JavaScript size of `dashboard` and its static dependencies fell from 507,104 to 436,008 bytes. The measurement counted each file in the Vite manifest once.

A visible tab sends its last known role and revision every 30 seconds. The [server](../src/server/routes/data.ts) derives the current role from the session. If both fields match, the server returns only metadata. In the local benchmark, the response body for a repeated guest request fell from 18,773 to 136 bytes. After sign-out, the browser replaces the privileged data with a guest snapshot containing an empty attendance list.

## Test execution

Node.js runs the TypeScript modules directly and isolates test files. Across five runs of `node scripts/test.mjs`, median execution time fell from 1.792 seconds for 63 tests to 0.585 seconds for 77 tests. The two measurements used different test suites. The same maintenance pass updated the Cloudflare tooling and build dependencies. At that time, npm reported no known vulnerabilities after a clean install.

The `npm run test:integration` command starts a separate server on an available port. Each run uses a temporary database and file store. The script stops the server and removes the temporary directory when the tests finish. A separate Windows build check verified that cleaning `dist` removed stale files from the previous build.

## Historical verification scope

During this work, repeated runs of `npm run test:coverage` reported over 93% line coverage, about 85% branch coverage and 90% function coverage. These figures cover only the `src/**/*.ts` modules loaded by the tests. They exclude `.tsx` components and modules that the tests never imported.

Mutation checks introduced seven faults in memory. The tests detected all seven, including a missing role check, a hidden deadline appearing in the list and classes with different end times being merged.

Browser checks covered date search, opening a class, selecting Sunday, signing in to a test account and undoing an absence. Fifteen HTTP scenarios covered the three roles, revision conflicts, attachments, deletion of linked records, exports, backups and analytics. These checks used no external Google accounts.
