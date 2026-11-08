import type { components, paths } from "./schema";

export type { components, paths };

type Schemas = components["schemas"];

export type ProjectResponse = Schemas["ProjectResponse"];
export type CreateProjectRequest = Schemas["CreateProjectRequest"];
export type RoomResponse = Schemas["RoomResponse"];
export type RoomStatus = Schemas["RoomStatus"];
export type CreateRoomRequest = Schemas["CreateRoomRequest"];
export type RoomSpec = Schemas["RoomSpec"];
export type Wall = Schemas["Wall"];
export type Opening = Schemas["Opening"];
export type RoomObject = Schemas["RoomObject"];
export type CatalogItemResponse = Schemas["CatalogItemResponse"];
export type CatalogItemType = Schemas["CatalogItemType"];
export type GenerationResponse = Schemas["GenerationResponse"];
export type GenerationStatus = Schemas["GenerationStatus"];
export type GenerationAccepted = Schemas["GenerationAccepted"];
export type AssistantReply = Schemas["AssistantReply"];
export type RoomIntent = Schemas["RoomIntent"];
export type InstallationResponse = Schemas["InstallationResponse"];
export type SaveInstallationRequest = Schemas["SaveInstallationRequest"];
export type ErrorBody = Schemas["ErrorBody"];

export interface Page<T> {
  items: T[];
  nextCursor?: string | null;
}
