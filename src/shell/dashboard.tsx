"use client";
import { useEffect, useState } from "react";
import { birthdaysOn, type Entity } from "../domain/index";
import BirthdayBanner, { BirthdayLoading } from "../features/birthdays/birthday-celebration";
import SettingsNavigation, { isSettingsPage } from "../features/settings/settings-navigation";
import { SITE_VERSION } from "../shared/site-version";
import { BrandSymbol } from "../shared/ui/brand";
import LegalLinks from "../shared/ui/legal-links";
import { ClassicSidebar, ClassicToolbar, DemoBanner } from "./classic-layout";
import { DashboardDialogs, LoadError, PendingMarks, UpdateNotice } from "./dashboard-notices";
import { useFinish } from "./finish-switch";
import { PageHeading } from "./page-heading";
import { PageRouter } from "./page-router";
import { PlannerHeader } from "./planner-header";
import { useDashboardController } from "./use-dashboard-controller";
import { useWorkspace, type ReadyWorkspace } from "./use-workspace";

export default function Dashboard() {
  const workspace = useWorkspace();
  const { payload, now, refresh, error } = workspace;
  const [opened, setOpened] = useState(false);
  const birthdays = payload ? birthdaysOn(payload.data.students, now.date) : [];
  const celebrate = birthdays.length > 0;
  const ready = payload !== null;

  useEffect(() => {
    if (!ready || opened) return;
    if (!celebrate) {
      setOpened(true);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setOpened(true), reduced ? 600 : 2200);
    return () => window.clearTimeout(timer);
  }, [ready, opened, celebrate]);

  if (!payload || !opened)
    return (
      <BirthdayLoading
        people={birthdays}
        date={now.date}
        error={error}
        onRetry={refresh}
        onContinue={() => setOpened(true)}
      />
    );
  return <DashboardContent workspace={{ ...workspace, payload }} birthdayStudents={birthdays} />;
}

function DashboardContent({
  workspace,
  birthdayStudents,
}: {
  workspace: ReadyWorkspace;
  birthdayStudents: Entity[];
}) {
  const model = useDashboardController(workspace, birthdayStudents);
  const { page, go, isAdmin, now } = model;
  const appearance = useFinish();
  const planner = appearance.finish !== "classic";
  return (
    <div
      className={"app-shell" + (birthdayStudents.length ? " birthday-day" : "")}
      data-site-version={SITE_VERSION}
    >
      {planner ? (
        <PlannerHeader model={model} appearance={appearance} />
      ) : (
        <ClassicSidebar model={model} />
      )}
      <div className="workspace">
        {!planner && <ClassicToolbar model={model} appearance={appearance} />}
        <main>
          {!planner && <DemoBanner model={model} />}
          <UpdateNotice model={model} />
          {birthdayStudents.length > 0 && (
            <BirthdayBanner
              key={
                now.date +
                ":" +
                birthdayStudents
                  .map((s) => s.id)
                  .sort()
                  .join(",")
              }
              people={birthdayStudents}
              date={now.date}
            />
          )}
          <PageHeading model={model} planner={planner} />
          {isAdmin && isSettingsPage(page) && <SettingsNavigation page={page} navigate={go} />}
          <LoadError model={model} />
          <PageRouter model={model} planner={planner} />
          <PendingMarks model={model} />
          <footer className="app-footer">
            <span>
              <BrandSymbol /> спільно.{" "}
            </span>
            <LegalLinks />
          </footer>
        </main>
      </div>
      <DashboardDialogs model={model} />
    </div>
  );
}
