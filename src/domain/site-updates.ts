type UpdateOptions = {
  currentVersion: string;
  fetchVersion: () => Promise<string>;
  isSafe: () => boolean;
  reload: (version: string) => void;
  onPending: (pending: boolean) => void;
};

export function createSiteUpdater(options: UpdateOptions) {
  let checking = false,
    applied = false;
  return {
    async check() {
      if (checking || applied) return;
      checking = true;
      try {
        const version = await options.fetchVersion();
        if (!/^[a-zA-Z0-9._-]{1,80}$/.test(version) || version === "development") return;
        const pending = version !== options.currentVersion;
        options.onPending(pending);
        if (pending && options.isSafe()) {
          applied = true;
          options.reload(version);
        }
      } catch {
        /* A failed version check must not interrupt the current page. */
      } finally {
        checking = false;
      }
    },
  };
}
