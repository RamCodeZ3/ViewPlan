import { describe, expect, it } from "vitest";

import { formatRelativeDay } from "./relative-date";

const now = new Date(2026, 10, 7, 16, 0);

describe("formatRelativeDay", () => {
  it.each([
    [new Date(2026, 10, 7, 1, 0), "hoy"],
    [new Date(2026, 10, 6, 23, 0), "ayer"],
    [new Date(2026, 10, 2, 12, 0), "hace 5 días"],
  ])("formats %s", (date, expected) => {
    expect(formatRelativeDay(date, now)).toBe(expected);
  });

  it("falls back to a date for old values", () => {
    expect(formatRelativeDay(new Date(2026, 0, 15), now)).toMatch(/2026/);
  });
});
