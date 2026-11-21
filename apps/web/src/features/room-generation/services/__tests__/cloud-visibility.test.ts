import { describe, expect, it } from "vitest";
import { cloudVisible } from "@/shared/scene/cloud-visibility";

describe("cloud visibility", () => {
  it("requires a URL, an enabled toggle and a successful load", () => {
    expect(cloudVisible("cloud.glb", true, null)).toBe(true);
    expect(cloudVisible("cloud.glb", false, null)).toBe(false);
    expect(cloudVisible(null, true, null)).toBe(false);
    expect(cloudVisible("cloud.glb", true, "cloud.glb")).toBe(false);
    expect(cloudVisible("new.glb", true, "cloud.glb")).toBe(true);
  });
});
