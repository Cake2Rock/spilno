export async function api(path: string, body?: any, options: RequestInit = {}) {
  const response = await fetch("/api/" + path, {
    ...options,
    ...(body !== undefined
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", ...options.headers },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const value: any = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(value.error || "Не вдалося виконати дію"), {
      status: response.status,
    });
  return value;
}
