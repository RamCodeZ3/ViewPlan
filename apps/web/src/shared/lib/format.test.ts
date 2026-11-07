import { describe, expect, it } from "vitest";

import { formatWithUnit, parseDecimal } from "./format";

describe("formatWithUnit", () => {
  it("separates meters with a space", () => {
    expect(formatWithUnit(5.31, "m", 1)).toBe("5.3 m");
  });

  it("attaches degrees", () => {
    expect(formatWithUnit(100, "°", 0)).toBe("100°");
  });
});

describe("parseDecimal", () => {
  it.each([
    ["0.90", 0.9],
    ["-20", -20],
    [" 2.4 ", 2.4],
    [".5", 0.5],
  ])("parses %s", (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });

  it.each(["", "abc", "1,5", "1.2.3", "1e3", "Infinity"])("rejects %s", (input) => {
    expect(parseDecimal(input)).toBeNull();
  });
});
