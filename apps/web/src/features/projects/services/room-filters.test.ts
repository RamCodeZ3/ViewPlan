import type { RoomResponse, RoomStatus } from "@sim/api-client";
import { describe, expect, it } from "vitest";

import { filterRooms, lastUpdated } from "./room-filters";

const room = (id: string, status: RoomStatus): RoomResponse => ({
  id,
  projectId: "p1",
  name: id,
  status,
  spec: null,
  modelUrl: null,
  deviceCount: 0,
  cableLength: 0,
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
});

const rooms = [
  room("a", "ready"),
  room("b", "generating"),
  room("c", "failed"),
  room("d", "draft"),
];

describe("filterRooms", () => {
  it.each([
    ["all", ["a", "b", "c", "d"]],
    ["ready", ["a"]],
    ["inProgress", ["b", "d"]],
    ["failed", ["c"]],
  ] as const)("filters %s", (filter, ids) => {
    expect(filterRooms(rooms, filter).map((r) => r.id)).toEqual(ids);
  });
});

describe("lastUpdated", () => {
  it("returns the latest ISO date", () => {
    expect(
      lastUpdated(["2026-11-01T00:00:00Z", "2026-11-05T10:00:00Z", "2026-11-03T00:00:00Z"]),
    ).toBe("2026-11-05T10:00:00Z");
  });

  it("returns null without dates", () => {
    expect(lastUpdated([])).toBeNull();
  });
});
