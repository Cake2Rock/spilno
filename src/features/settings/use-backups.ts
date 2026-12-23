import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api/client";
import { errorMessage } from "../../shared/api/workspace";

type BackupIndex = {
  backups: { id: string; createdAt: string; size: number; kind: string; mirrorStatus: string }[];
  excel: { key: string }[];
  schedule: string | null;
  mirrorConfigured: boolean;
  drive: { folderUrl: string; active: boolean; schedule: string } | null;
  lastDriveArchive: { folderUrl: string; completedAt: string } | null;
};

export function useBackups(enabled: boolean, notify: (message: string) => void) {
  const [backups, setBackups] = useState<BackupIndex | null>(null);
  const loadBackups = useCallback(async () => {
    try {
      setBackups(await api("backups"));
    } catch (error) {
      notify(errorMessage(error));
    }
  }, [notify]);
  useEffect(() => {
    if (enabled) void loadBackups();
    else setBackups(null);
  }, [enabled, loadBackups]);
  return { backups, loadBackups };
}
