export type StartErrorDetail = { kind: "unreachable" } | { kind: "api"; message: string };

export function startErrorDetail(error: unknown): StartErrorDetail | null {
  if (typeof error !== "object" || error === null) return null;
  const { status, data } = error as { status?: unknown; data?: { message?: unknown } };
  if (status === "FETCH_ERROR") return { kind: "unreachable" };
  return typeof data?.message === "string" ? { kind: "api", message: data.message } : null;
}
