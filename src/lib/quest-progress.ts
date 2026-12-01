import {
  checkpoints,
  questTokens,
  type CheckpointId,
  type QuestTokenId,
} from "@/data/portfolio";
import { questCoins } from "@/lib/quest-world";
import type { QuestProgress } from "@/lib/quest-types";

export const QUEST_SAVE_KEY = "rohit-quest-progress-v1";
export const emptyProgress = (): QuestProgress => ({
  landmarks: [],
  tokens: [],
  coins: [],
  lastLandmark: null,
});
export const questComplete = (progress: QuestProgress) =>
  checkpoints.every(({ id }) => progress.landmarks.includes(id)) &&
  questTokens.every(({ id }) => progress.tokens.includes(id));

export function readProgress(): QuestProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(QUEST_SAVE_KEY) ?? "null");
    if (
      !saved ||
      saved.version !== 1 ||
      !Array.isArray(saved.landmarks) ||
      !Array.isArray(saved.tokens) ||
      !Array.isArray(saved.coins)
    )
      return emptyProgress();
    const landmarks = checkpoints
      .filter(({ id }) => saved.landmarks.includes(id))
      .map(({ id }) => id);
    return {
      landmarks,
      tokens: questTokens
        .filter(({ id }) => saved.tokens.includes(id))
        .map(({ id }) => id),
      coins: questCoins
        .filter(({ id }) => saved.coins.includes(id))
        .map(({ id }) => id),
      lastLandmark: landmarks.includes(saved.lastLandmark as CheckpointId)
        ? saved.lastLandmark
        : null,
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: QuestProgress) {
  try {
    localStorage.setItem(
      QUEST_SAVE_KEY,
      JSON.stringify({ version: 1, ...progress }),
    );
  } catch {
    /* The current adventure remains playable when storage is unavailable. */
  }
}

export type CollectibleEvent =
  { kind: "coin"; id: number } | { kind: "token"; id: QuestTokenId };
