import type { RoomResponse, RoomStatus } from "@sim/api-client";

export type RoomFilter = "all" | "ready" | "inProgress" | "failed";

export const roomFilters: readonly RoomFilter[] = ["all", "ready", "inProgress", "failed"];

const statusesByFilter: Record<Exclude<RoomFilter, "all">, readonly RoomStatus[]> = {
  ready: ["ready"],
  inProgress: ["generating", "draft"],
  failed: ["failed"],
};

export function filterRooms(rooms: readonly RoomResponse[], filter: RoomFilter): RoomResponse[] {
  if (filter === "all") return [...rooms];
  const statuses = statusesByFilter[filter];
  return rooms.filter((room) => statuses.includes(room.status));
}

export function lastUpdated(dates: readonly string[]): string | null {
  return dates.reduce<string | null>(
    (latest, date) => (latest === null || date > latest ? date : latest),
    null,
  );
}
