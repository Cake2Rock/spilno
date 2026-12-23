import { getAnalytics, recordPageView } from "../routes/analytics.ts";
import { changePassword, loginOrSetup, logout, registerOwner } from "../routes/authentication.ts";
import { createBackup, downloadBackup, listBackups, restoreBackup } from "../routes/backups.ts";
import { getData } from "../routes/data.ts";
import {
  downloadDeadlineFile,
  exportJournal,
  getArchivedJournal,
  saveDeadlineWithFiles,
} from "../routes/files.ts";
import { maintainSite } from "../routes/maintenance.ts";
import { changeRecords } from "../routes/records.ts";
import type { Route } from "./context";
export const routes: Route[] = [
  {
    matches: ({ path, request }) => path === "analytics/event" && request.method === "POST",
    access: "public",
    handle: recordPageView,
  },
  {
    matches: ({ path, request }) => path === "analytics" && request.method === "GET",
    access: "public",
    handle: getAnalytics,
  },
  {
    matches: ({ path, request }) => path === "owner-setup" && request.method === "POST",
    access: "public",
    handle: registerOwner,
  },
  {
    matches: ({ path, request }) => path === "maintenance",
    access: "public",
    handle: maintainSite,
  },
  {
    matches: ({ path, request }) => path === "deadline-file" && request.method === "GET",
    access: "public",
    handle: downloadDeadlineFile,
  },
  {
    matches: ({ path, request }) => path === "data" && request.method === "GET",
    access: "public",
    handle: getData,
  },
  {
    matches: ({ path, request }) => path === "logout" && request.method === "POST",
    access: "public",
    handle: logout,
  },
  {
    matches: ({ path, request }) => ["login", "setup"].includes(path) && request.method === "POST",
    access: "public",
    handle: loginOrSetup,
  },
  {
    matches: ({ path, request }) => path === "task-save" && request.method === "POST",
    access: "manager",
    handle: saveDeadlineWithFiles,
  },
  {
    matches: ({ path, request }) => path === "password" && request.method === "POST",
    access: "manager",
    handle: changePassword,
  },
  {
    matches: ({ path, request }) => path === "export" && request.method === "GET",
    access: "manager",
    handle: exportJournal,
  },
  {
    matches: ({ path, request }) => path === "backups" && request.method === "GET",
    access: "manager",
    handle: listBackups,
  },
  {
    matches: ({ path, request }) => path === "backup" && request.method === "POST",
    access: "manager",
    handle: createBackup,
  },
  {
    matches: ({ path, request }) => path.startsWith("backup/") && request.method === "GET",
    access: "manager",
    handle: downloadBackup,
  },
  {
    matches: ({ path, request }) => path === "excel-archive" && request.method === "GET",
    access: "manager",
    handle: getArchivedJournal,
  },
  {
    matches: ({ path, request }) => path === "restore" && request.method === "POST",
    access: "manager",
    handle: restoreBackup,
  },
  {
    matches: ({ path, request }) => path === "change" && request.method === "POST",
    access: "manager",
    handle: changeRecords,
  },
];
