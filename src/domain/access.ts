export const canManage = (role: unknown) => role === "admin" || role === "owner";
export const isOwner = (role: unknown) => role === "owner";
