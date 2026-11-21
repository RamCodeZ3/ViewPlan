export function cloudVisible(
  url: string | null | undefined,
  enabled: boolean,
  failedUrl: string | null,
): boolean {
  return Boolean(url && enabled && failedUrl !== url);
}
