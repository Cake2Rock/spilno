import { Archive, Clock3, Layers, Settings2 } from "lucide-react";

export const settingsSections = [
  ["settings", "Загальні", Settings2],
  ["slots", "Час пар", Clock3],
  ["semesters", "Семестри", Layers],
  ["backups", "Резервні копії", Archive],
] as const;

export function isSettingsPage(page: string) {
  return settingsSections.some(([key]) => key === page);
}

export default function SettingsNavigation({
  page,
  navigate,
}: {
  page: string;
  navigate: (page: string) => void;
}) {
  return (
    <nav className="settings-navigation" aria-label="Розділи налаштувань">
      {settingsSections.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-current={page === key ? "page" : undefined}
          onClick={() => navigate(key)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
