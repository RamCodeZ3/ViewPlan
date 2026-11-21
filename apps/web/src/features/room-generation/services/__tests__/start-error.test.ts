import { describe, expect, it } from "vitest";

import { startErrorDetail } from "../start-error";

describe("startErrorDetail", () => {
  it("reads the API error message", () => {
    const error = {
      status: 400,
      data: { code: "invalid_upload", message: "The video exceeds 150 MB" },
    };
    expect(startErrorDetail(error)).toEqual({ kind: "api", message: "The video exceeds 150 MB" });
  });

  it("detects an unreachable API", () => {
    expect(startErrorDetail({ status: "FETCH_ERROR", error: "TypeError" })).toEqual({
      kind: "unreachable",
    });
  });

  it.each([undefined, null, { status: 500, data: "boom" }])("ignores %s", (error) => {
    expect(startErrorDetail(error)).toBeNull();
  });
});
