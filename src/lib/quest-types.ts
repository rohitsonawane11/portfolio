import type { CheckpointId, QuestTokenId } from "@/data/portfolio";

import type { CollectibleEvent } from "@/lib/quest-progress";

export interface QuestProgress {
  landmarks: CheckpointId[];
  tokens: QuestTokenId[];
  coins: number[];
  lastLandmark: CheckpointId | null;
}

export type TouchAction = "left" | "right" | "jump";
export interface QuestStatus {
  coins: number;
  checkpoint: string;
  prompt: CheckpointId | null;
}
export interface QuestHandle {
  discover: (id: CheckpointId) => void;
  travel: (id: CheckpointId) => void;
  pause: (paused: boolean) => void;
  mute: (muted: boolean) => void;
  touch: (action: TouchAction, pressed: boolean) => void;
  interact: () => void;
}
export interface QuestCallbacks {
  onCollect: (event: CollectibleEvent) => void;
  onReady: (handle: QuestHandle) => void;
  onInteraction: (id: CheckpointId) => void;
  onStatus: (status: QuestStatus) => void;
  onError: () => void;
}
