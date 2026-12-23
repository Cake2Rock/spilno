export function routeForHash(hash: string, pages: ReadonlySet<string>) {
  const key = hash.slice(1);
  if (key.startsWith("owner-setup?")) {
    const invite = new URLSearchParams(key.slice("owner-setup?".length)).get("invite");
    if (invite) return { page: "overview", invite };
  }
  const page = key === "tasks" ? "deadlines" : key;
  return { page: pages.has(page) ? page : "overview" };
}

export function mayDismissEditor(state: string | undefined, confirm: (message: string) => boolean) {
  if (state === "saving") return false;
  return state !== "dirty" || confirm("Відкинути незбережені зміни?");
}
