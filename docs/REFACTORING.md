# Initial refactoring

This report covers the first refactoring pass, before the attendance optimizations and the lecture notes feature. See the [README](../README.md#checks) for current checks and the [performance report](OPTIMIZATION.md) for subsequent measurements.

## Module boundaries

The table records line counts for five entry points at the time of the refactor. Each entry point delegates work to smaller modules. The counts exclude those new modules.

| Entry point                   | Lines before | Lines after | Responsibilities moved into separate modules                                      |
| ----------------------------- | -----------: | ----------: | --------------------------------------------------------------------------------- |
| `dashboard.tsx`               |          578 |         106 | Navigation menu, header, page selection, dialogs and notifications                |
| `use-dashboard-controller.ts` |          473 |          90 | Requests, filters, navigation, attendance state and confirmation prompts          |
| `entity-form.tsx`             |          649 |         104 | Field rules, class times, recurrence, attachments and links                       |
| `screenshot-attendance.tsx`   |          767 |         123 | Image queue, participant label review, manual corrections and the attendance list |
| `classroom.ts`                |          599 |         100 | Authorization, settings storage, Google API requests and assignment conversion    |

For example, the deadline list and its empty state used to evaluate the same filter independently. Both now use the result of [selectDeadlines](../src/features/deadlines/deadline-query.ts). A change to the filter applies to both views.

## Implementation

1. Verified the starting revision and isolated the development copy from the production site.
2. Added tests for time boundaries, subject filters and deletion warnings for attached files and attendance records.
3. Extracted business rules into functions that run without a browser. Added response validation before the client renders server data.
4. Split the dashboard, forms and attendance register into components. Separated image processing from the review interface and moved Classroom integration into dedicated modules.
5. Organized planner styles by screen region, added a local startup command and documented the [module layout](ARCHITECTURE.md).
6. Built the application and checked types, formatting, automated tests and browser behavior.

## Historical verification

At the end of this pass, all 63 unit tests passed, including 19 new tests. A separate mutation check changed six conditions in memory. The tests detected all six changes.

Ten local HTTP scenarios passed. They covered permissions, exam scheduling, attendance, revision conflicts, attachments, Excel export, deletion of linked records, backups and analytics.

Browser checks covered navigation from the overview to a selected day, filtering deadlines by subject and switching layouts. Classroom tests used fixtures. This pass did not exercise live Google sign-in or browser recognition of new participant images.
