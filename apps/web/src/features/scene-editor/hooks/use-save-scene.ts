import { useCallback, useState } from "react";

import { useAppDispatch, useAppSelector } from "@/store/hooks";

import { useSaveInstallationMutation } from "../services/editor-api";
import { sceneSaved } from "../store/editor-slice";
import { selectSceneDocument, selectSceneVersion } from "../store/selectors";

export type SaveProblem = "conflict" | "failed" | null;

export function useSaveScene(roomId: string) {
  const dispatch = useAppDispatch();
  const scene = useAppSelector(selectSceneDocument);
  const version = useAppSelector(selectSceneVersion);
  const [saveInstallation, { isLoading }] = useSaveInstallationMutation();
  const [problem, setProblem] = useState<SaveProblem>(null);

  const save = useCallback(async () => {
    setProblem(null);
    try {
      const saved = await saveInstallation({ roomId, scene, version: version ?? 0 }).unwrap();
      dispatch(sceneSaved(saved.version));
    } catch (error) {
      const status = (error as { status?: unknown }).status;
      setProblem(status === 409 ? "conflict" : "failed");
    }
  }, [dispatch, roomId, saveInstallation, scene, version]);

  return { save, isSaving: isLoading, problem, clearProblem: () => setProblem(null) };
}
