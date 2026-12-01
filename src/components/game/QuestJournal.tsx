"use client";

import { useState } from "react";
import {
  checkpoints,
  questTokens,
  questCopy,
  type CheckpointId,
} from "@/data/portfolio";
import type { QuestProgress } from "@/lib/quest-types";

export function QuestJournal({
  progress,
  expanded,
  ready,
  onTravel,
  onReset,
}: {
  progress: QuestProgress;
  expanded: boolean;
  ready: boolean;
  onTravel: (id: CheckpointId) => void;
  onReset: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div
      id="checkpoint-choices"
      className={`checkpoint-bar quest-journal ${expanded ? "is-expanded" : ""}`}
      aria-label={questCopy.journal}
      role="region"
    >
      <p className="journal-objective">{questCopy.objective}</p>
      {checkpoints.map((point) => (
        <button
          key={point.id}
          disabled={!ready}
          aria-label={point.short}
          aria-describedby={`discovery-${point.id}`}
          data-discovered={progress.landmarks.includes(point.id)}
          onClick={() => onTravel(point.id)}
        >
          <span aria-hidden="true">
            {progress.landmarks.includes(point.id) ? "✓ " : "◇ "}
          </span>
          {point.short}
          <span className="sr-only" id={`discovery-${point.id}`}>
            {progress.landmarks.includes(point.id)
              ? questCopy.discovered
              : questCopy.undiscovered}
          </span>
        </button>
      ))}
      <ul className="token-clues">
        {questTokens.map((token) => (
          <li
            key={token.id}
            data-collected={progress.tokens.includes(token.id)}
          >
            <strong>
              <span aria-hidden="true">
                {progress.tokens.includes(token.id) ? "✓ " : "✦ "}
              </span>
              {token.name}
            </strong>
            <span>
              {progress.tokens.includes(token.id)
                ? questCopy.collected
                : token.clue}
            </span>
          </li>
        ))}
      </ul>
      <div className="journal-reset">
        <span>
          {questCopy.bonusCoins}: {progress.coins.length}
        </span>
        {confirming ? (
          <div className="reset-confirmation">
            <p>{questCopy.confirmReset}</p>
            <button
              onClick={() => {
                setConfirming(false);
                onReset();
              }}
            >
              {questCopy.confirm}
            </button>
            <button autoFocus onClick={() => setConfirming(false)}>
              {questCopy.cancel}
            </button>
          </div>
        ) : (
          <button disabled={!ready} onClick={() => setConfirming(true)}>
            {questCopy.reset}
          </button>
        )}
      </div>
    </div>
  );
}
