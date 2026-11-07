export type Unit = "m" | "°";

export function formatNumber(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

export function formatWithUnit(value: number, unit: Unit, decimals: number): string {
  const number = formatNumber(value, decimals);
  return unit === "°" ? `${number}°` : `${number} ${unit}`;
}

export function parseDecimal(input: string): number | null {
  const normalized = input.trim();
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
