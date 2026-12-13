"use client";

import type { MountSurface } from "@sim/scene-engine";
import type { ReactNode } from "react";
import { useEffect } from "react";

import { routes } from "@/shared/lib/routes";
import {
  Alert,
  Breadcrumb,
  Button,
  ButtonLink,
  SidePanel,
  StatusBadge,
  TopBar,
  Workspace,
} from "@/shared/ui";
import { RefreshIcon, SaveIcon } from "@/shared/ui/icons";
import { roomStatusTone } from "@/shared/ui/theme";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useGetProjectQuery } from "@/store/room-endpoints";

import { editorCopy } from "../copy";
import { useCableRouting } from "../hooks/use-cable-routing";
import { useCatalogEntries, useEditorRoom } from "../hooks/use-editor-room";
import { useEditorShortcuts } from "../hooks/use-editor-shortcuts";
import { useFurnitureEditor } from "../hooks/use-furniture-editor";
import { useRoomCoverage } from "../hooks/use-room-coverage";
import { useSaveScene } from "../hooks/use-save-scene";
import { useMountSurfaces } from "../hooks/use-scene-layout";
import { useGetInstallationQuery } from "../services/editor-api";
import { fromApiScene } from "../services/scene-document";
import { sceneLoaded } from "../store/editor-slice";
import { selectEditorRoomId, selectIsDirty, selectSceneVersion } from "../store/selectors";
import { CatalogPanel } from "./catalog-panel";
import { DogPanel } from "./dog-panel";
import { Inspector } from "./inspector";
import { NavigationTools } from "./navigation-tools";
import { StatsStrip } from "./stats-strip";
import { Viewport } from "./viewport";

export interface SceneEditorScreenProps {
  projectId: string;
  roomId: string;
  viewWindow: ReactNode;
  /** Chat to extend or update the room, shown under the catalog. */
  assistant?: ReactNode;
}

function SaveState({ saving }: { saving: boolean }) {
  const dirty = useAppSelector(selectIsDirty);
  const version = useAppSelector(selectSceneVersion);
  const copy = editorCopy.saveState;
  const label = saving
    ? copy.saving
    : dirty
      ? copy.unsaved
      : version
        ? copy.saved(version)
        : copy.empty;
  return (
    <span role="status" className="font-mono text-xs text-text-subtle">
      {label}
    </span>
  );
}

const NO_SURFACES: readonly MountSurface[] = [];

export function SceneEditorScreen({
  projectId,
  roomId,
  viewWindow,
  assistant,
}: SceneEditorScreenProps) {
  const dispatch = useAppDispatch();
  const project = useGetProjectQuery(projectId);
  const { room, spec, geometry } = useEditorRoom(roomId);
  const catalog = useCatalogEntries();
  const installation = useGetInstallationQuery(roomId);
  const loadedRoomId = useAppSelector(selectEditorRoomId);
  const dirty = useAppSelector(selectIsDirty);
  const { save, isSaving, problem, clearProblem } = useSaveScene(roomId);
  const mountSurfaces = useMountSurfaces(geometry?.mountBase ?? NO_SURFACES, catalog.bySlug);
  const coverage = useRoomCoverage(spec, catalog.bySlug);
  useCableRouting(geometry?.surfaces ?? null);

  useEffect(() => {
    if (installation.data && loadedRoomId !== roomId) {
      dispatch(
        sceneLoaded({
          roomId,
          scene: fromApiScene(installation.data.scene),
          version: installation.data.version,
        }),
      );
    }
  }, [dispatch, installation.data, loadedRoomId, roomId]);

  const canSave = loadedRoomId === roomId && dirty && !isSaving;
  useEditorShortcuts(
    () => {
      if (canSave) void save();
    },
    { catalog: catalog.bySlug, surfaces: mountSurfaces, obstacles: geometry?.obstacles ?? [] },
  );

  const reload = async () => {
    const fresh = await installation.refetch();
    if (fresh.data) {
      dispatch(
        sceneLoaded({ roomId, scene: fromApiScene(fresh.data.scene), version: fresh.data.version }),
      );
    }
    clearProblem();
  };

  const status = room.currentData?.status;
  const ready = spec !== null && geometry !== null;
  const furniture = useFurnitureEditor(
    roomId,
    room.currentData,
    mountSurfaces,
    catalog.bySlug,
    status === "generating" ||
      room.isFetching ||
      loadedRoomId !== roomId ||
      catalog.isLoading ||
      catalog.isError,
  );

  return (
    <>
      <TopBar
        actions={
          <>
            <SaveState saving={isSaving} />
            <ButtonLink
              href={routes.roomGenerate(projectId, roomId)}
              icon={<RefreshIcon size={16} />}
            >
              {editorCopy.regenerate}
            </ButtonLink>
            <Button
              variant="primary"
              icon={<SaveIcon size={16} />}
              disabled={!canSave}
              onClick={() => void save()}
            >
              {editorCopy.save}
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <Breadcrumb
            items={[
              { label: editorCopy.breadcrumbRoot, href: routes.home() },
              { label: project.data?.name ?? "…", href: routes.project(projectId) },
              { label: room.data?.name ?? "…" },
            ]}
          />
          {status && (
            <StatusBadge tone={roomStatusTone[status]} label={editorCopy.roomStatus[status]} />
          )}
        </div>
      </TopBar>
      <Workspace
        left={
          <SidePanel
            label={editorCopy.catalog.label}
            side="left"
            className="app-scrollbar min-[1100px]:max-h-[calc(100dvh-var(--spacing-topbar))] min-[1100px]:overflow-y-auto"
          >
            <NavigationTools />
            <CatalogPanel
              key={roomId}
              entries={catalog.entries}
              disabled={!ready}
              furniture={furniture}
            />
            <DogPanel />
            {assistant}
          </SidePanel>
        }
        right={
          geometry ? (
            <Inspector
              catalog={catalog.bySlug}
              surfaces={geometry.surfaces}
              mountBase={geometry.mountBase}
              obstacles={geometry.obstacles}
              coverage={coverage}
            />
          ) : null
        }
      >
        {problem === "conflict" && (
          <Alert
            tone="danger"
            title={editorCopy.conflict.title}
            action={<Button onClick={() => void reload()}>{editorCopy.conflict.action}</Button>}
          >
            {editorCopy.conflict.body}
          </Alert>
        )}
        {problem === "failed" && <Alert tone="danger" title={editorCopy.saveFailed} />}
        {ready && geometry && spec ? (
          <Viewport
            spec={spec}
            geometry={geometry}
            coverage={coverage}
            furniture={furniture}
            updating={status === "generating"}
            catalog={catalog.bySlug}
            dimensionsLabel={editorCopy.dimensions(
              spec.dimensions.width,
              spec.dimensions.length,
              spec.dimensions.height,
            )}
            viewWindow={viewWindow}
          />
        ) : (
          <div className="flex min-h-[560px] flex-1 flex-col items-center justify-center gap-4 rounded-lg border border-border bg-viewport p-6 text-center">
            {room.isLoading ? (
              <span role="status" className="text-text-muted">
                {editorCopy.viewport.loading}
              </span>
            ) : (
              <>
                <p className="m-0 text-text-muted">{editorCopy.viewport.notReady}</p>
                <ButtonLink variant="primary" href={routes.roomGenerate(projectId, roomId)}>
                  {editorCopy.viewport.generate}
                </ButtonLink>
              </>
            )}
          </div>
        )}
        <StatsStrip catalog={catalog.bySlug} coverage={coverage} />
      </Workspace>
    </>
  );
}
