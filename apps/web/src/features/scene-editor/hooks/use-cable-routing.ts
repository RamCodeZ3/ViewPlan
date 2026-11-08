import type { MountSurface } from "@sim/scene-engine";
import { useEffect, useMemo } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { cableGraph, needsRoute, routeFor } from "../services/cabling";
import { cableRouted } from "../store/editor-slice";
import { selectCables, selectDevices } from "../store/selectors";

/** Pause after the last change, so a drag reroutes once when it settles. */
const SETTLE_MS = 180;

/** Keeps every cable routed along walls and ceiling between its devices and waypoints. */
export function useCableRouting(surfaces: readonly MountSurface[] | null) {
  const dispatch = useAppDispatch();
  const devices = useAppSelector(selectDevices);
  const cables = useAppSelector(selectCables);
  const graph = useMemo(() => (surfaces ? cableGraph(surfaces) : null), [surfaces]);

  useEffect(() => {
    if (!surfaces || !graph) return;
    const stale = cables.filter((cable) => needsRoute(cable, devices));
    if (stale.length === 0) return;
    const timer = setTimeout(() => {
      for (const cable of stale) {
        const from = devices[cable.from];
        const to = devices[cable.to];
        if (!from || !to) continue;
        const path = routeFor(from.position, to.position, cable.waypoints ?? [], surfaces, graph);
        dispatch(cableRouted({ id: cable.id, path }));
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [cables, devices, dispatch, graph, surfaces]);

  return graph;
}
