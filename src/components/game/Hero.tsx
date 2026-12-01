"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ChevronRight,
  Coins,
  Gamepad2,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
  Smartphone,
} from "lucide-react";
import {
  checkpoints,
  profile,
  contentLabels,
  questCopy,
  questTokens,
  type CheckpointId,
} from "@/data/portfolio";
import type {
  QuestHandle,
  QuestStatus,
  QuestProgress,
  TouchAction,
} from "@/lib/quest-types";
import { QuestPanel } from "./QuestPanel";
import { GameErrorBoundary } from "./GameErrorBoundary";
import { TouchControls } from "@/components/game/TouchControls";
import { QuestJournal } from "@/components/game/QuestJournal";
import {
  emptyProgress,
  readProgress,
  saveProgress,
  questComplete,
  type CollectibleEvent,
} from "@/lib/quest-progress";
import { lockPageScroll } from "@/lib/scroll-lock";

const QuestGame = dynamic(() => import("./QuestGame"), { ssr: false });

export function Hero() {
  const [playing, setPlaying] = useState(false);
  const [mobilePlay, setMobilePlay] = useState(false);
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);
  const [controlsVersion, setControlsVersion] = useState(0);
  const [showCheckpoints, setShowCheckpoints] = useState(false);
  const playButton = useRef<HTMLElement | null>(null);
  const playView = useRef<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [panel, setPanel] = useState<CheckpointId | null>(null);
  const [status, setStatus] = useState<QuestStatus>({
    coins: 0,
    checkpoint: "Welcome Meadows",
    prompt: null,
  });
  const [progress, setProgress] = useState<QuestProgress>(emptyProgress);
  const [initialProgress, setInitialProgress] =
    useState<QuestProgress>(emptyProgress);
  const progressRef = useRef<QuestProgress>(emptyProgress());
  const loadedProgress = useRef(false);
  const [notice, setNotice] = useState<{
    text: string;
    complete: boolean;
  } | null>(null);
  const commitProgress = useCallback(
    (next: QuestProgress, message?: string) => {
      const completedNow =
        !questComplete(progressRef.current) && questComplete(next);
      progressRef.current = next;
      setProgress(next);
      saveProgress(next);
      if (completedNow || message)
        setNotice({
          text: completedNow ? questCopy.celebration : message!,
          complete: completedNow,
        });
    },
    [],
  );
  const onCollect = useCallback(
    (event: CollectibleEvent) => {
      const current = progressRef.current;
      if (event.kind === "coin") {
        if (!current.coins.includes(event.id))
          commitProgress({ ...current, coins: [...current.coins, event.id] });
      } else if (!current.tokens.includes(event.id)) {
        commitProgress(
          { ...current, tokens: [...current.tokens, event.id] },
          `${questCopy.tokenFound}: ${questTokens.find((token) => token.id === event.id)?.name}`,
        );
      }
    },
    [commitProgress],
  );
  const handle = useRef<QuestHandle | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(true);
  const panelRef = useRef<CheckpointId | null>(null);
  const pausedRef = useRef(false);
  const onReady = useCallback((api: QuestHandle) => {
    handle.current = api;
    api.mute(mutedRef.current);
    api.pause(pausedRef.current || !!panelRef.current);
    setReady(true);
    // Scene restarts clear input; remount the controls to release captured pointers
    // and reset pressed visuals after a real canvas resize.
    setControlsVersion((version) => version + 1);
  }, []);
  const onInteraction = useCallback(
    (id: CheckpointId) => {
      const current = progressRef.current;
      const first = !current.landmarks.includes(id);
      commitProgress(
        {
          ...current,
          landmarks: first ? [...current.landmarks, id] : current.landmarks,
          lastLandmark: id,
        },
        first
          ? `${questCopy.landmarkFound}: ${checkpoints.find((point) => point.id === id)?.label}`
          : undefined,
      );
      handle.current?.discover(id);
      handle.current?.pause(true);
      panelRef.current = id;
      setPanel(id);
    },
    [commitProgress],
  );
  const onError = useCallback(() => {
    setMobilePlay(false);
    setFailed(true);
    setPlaying(false);
    setReady(false);
    handle.current = null;
  }, []);
  const closePanel = useCallback(() => {
    panelRef.current = null;
    setPanel(null);
    handle.current?.pause(pausedRef.current);
  }, []);
  useEffect(() => {
    if (!notice || panel || paused || !playing) return;
    const timeout = window.setTimeout(
      () => setNotice(null),
      notice.complete ? 8000 : 5000,
    );
    return () => window.clearTimeout(timeout);
  }, [notice, panel, paused, playing]);
  useEffect(() => {
    if (!playing || ready) return;
    const timeout = window.setTimeout(onError, 25000);
    return () => window.clearTimeout(timeout);
  }, [playing, ready, onError]);
  useEffect(() => {
    if (!playing) return;
    const onWindowBlur = () => {
      pausedRef.current = true;
      setPaused(true);
      handle.current?.pause(true);
    };
    const onVisibility = () => {
      if (document.hidden) onWindowBlur();
    };
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [playing]);
  const pause = (value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
    handle.current?.pause(value);
  };
  useEffect(() => {
    if (!mobilePlay || !playing) return;
    const scrollY = window.scrollY;
    const view = playView.current;
    const startButton = playButton.current;
    const unlock = lockPageScroll();
    const background = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".site-header, #quick-portfolio, .site-footer, .skip-link",
      ),
    ).map((element) => ({ element, inert: element.inert }));
    background.forEach(({ element }) => {
      element.inert = true;
    });
    view?.focus({ preventScroll: true });
    return () => {
      background.forEach(({ element, inert }) => {
        element.inert = inert;
      });
      unlock();
      window.scrollTo({ top: scrollY, behavior: "instant" });
      const returnTarget = startButton?.isConnected
        ? startButton
        : view?.querySelector<HTMLElement>(".start-mobile");
      returnTarget?.focus({ preventScroll: true });
    };
  }, [mobilePlay, playing]);
  const exit = () => {
    handle.current?.pause(true);
    panelRef.current = null;
    setPanel(null);
    setPlaying(false);
    setMobilePlay(false);
    setReady(false);
    setShowCheckpoints(false);
    handle.current = null;
  };
  const start = (event: { currentTarget: HTMLElement }) => {
    if (!loadedProgress.current) {
      progressRef.current = readProgress();
      loadedProgress.current = true;
    }
    setProgress(progressRef.current);
    setInitialProgress(progressRef.current);
    setNotice({
      text: progressRef.current.lastLandmark
        ? questCopy.resumed
        : questCopy.objective,
      complete: false,
    });
    playButton.current = event.currentTarget;
    setMobilePlay(
      window.matchMedia("(max-width: 1000px), (pointer: coarse)").matches,
    );
    setShowCheckpoints(false);
    setFailed(false);
    setReady(false);
    pausedRef.current = false;
    setPaused(false);
    setPlaying(true);
  };
  const quick = () => {
    if (playing) pause(true);
  };
  const focusGame = () =>
    shell.current
      ?.querySelector<HTMLElement>(".game-canvas")
      ?.focus({ preventScroll: true });
  const touch = useCallback((action: TouchAction, value: boolean) => {
    handle.current?.touch(action, value);
  }, []);

  return (
    <section
      className={`hero ${playing ? "is-playing" : ""} ${mobilePlay && playing ? "mobile-play" : ""}`}
      ref={playView}
      role={mobilePlay && playing ? "dialog" : undefined}
      aria-modal={mobilePlay && playing ? true : undefined}
      tabIndex={mobilePlay && playing ? -1 : undefined}
      onKeyDown={(event) => {
        if (!mobilePlay || panel) return;
        if (event.key === "Escape") {
          event.preventDefault();
          exit();
        }
        if (event.key !== "Tab") return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], [tabindex="0"]',
          ),
        ).filter((element) => element.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === event.currentTarget)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      aria-label="Welcome to Rohit Quest"
    >
      <div
        className="hero-viewport"
        ref={shell}
        onKeyDown={(event) => {
          if (event.key === "Escape" && playing && !panel && !mobilePlay) {
            pause(!paused);
            event.preventDefault();
          }
        }}
        onBlur={(event) => {
          if (
            playing &&
            !event.currentTarget.parentElement?.contains(event.relatedTarget) &&
            !panelRef.current
          )
            pause(true);
        }}
      >
        <div className="hero-scenery" aria-hidden="true" />
        <div className="hero-wash" aria-hidden="true" />
        <div className="hero-hud">
          <div className="hud-world">
            <span className="world-icon" aria-hidden="true">
              ✦
            </span>
            <span className="pixel">
              WORLD 01<small>{status.checkpoint.toUpperCase()}</small>
            </span>
          </div>
          <div className="hud-actions">
            {mobilePlay && playing && (
              <button
                className="checkpoint-toggle"
                disabled={!ready}
                aria-expanded={showCheckpoints}
                aria-controls="checkpoint-choices"
                onClick={() => setShowCheckpoints(!showCheckpoints)}
              >
                {contentLabels.checkpoints}
              </button>
            )}
            <span className="hud-stars" aria-label="Three decorative stars">
              ★ ★ ★
            </span>
            {playing && (
              <span className="coin-count">
                <Coins size={17} />
                {status.coins.toString().padStart(2, "0")}
              </span>
            )}
            {playing && (
              <>
                <button
                  className="hud-button"
                  aria-label={muted ? "Enable sound" : "Mute sound"}
                  onClick={() => {
                    mutedRef.current = !muted;
                    setMuted(!muted);
                    handle.current?.mute(!muted);
                  }}
                  title={muted ? "Sound off" : "Sound on"}
                >
                  {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  {mobilePlay && <span>{contentLabels.sound}</span>}
                </button>
                <button
                  className="hud-button"
                  aria-label={paused ? "Resume adventure" : "Pause adventure"}
                  onClick={() => {
                    pause(!paused);
                    focusGame();
                  }}
                >
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                  {mobilePlay && (
                    <span>
                      {paused ? contentLabels.resume : contentLabels.pause}
                    </span>
                  )}
                </button>
              </>
            )}
            {mobilePlay && playing && (
              <button className="play-exit" onClick={exit}>
                {contentLabels.exitGame}
              </button>
            )}
            <a href="#quick-portfolio" className="skip-game" onClick={quick}>
              SKIP GAME <ChevronRight size={14} />
            </a>
          </div>
        </div>
        {!playing && (
          <>
            <div className="hero-copy">
              <span className="hero-kicker">
                <span /> A PORTFOLIO WITH A SIDE OF ADVENTURE
              </span>
              <h1>
                HI, I’M
                <br />
                <span>
                  ROHIT<span className="title-period">.</span>
                </span>
              </h1>
              <p className="hero-role">{profile.role}</p>
              <p className="hero-description">{profile.heroDescription}</p>
              <div className="hero-buttons">
                <button
                  className="button button-gold start-desktop"
                  onClick={start}
                >
                  <Play size={16} fill="currentColor" /> Start exploring
                </button>
                <button
                  className="button button-gold start-mobile"
                  onClick={start}
                >
                  <Gamepad2 size={19} /> Play mini game
                </button>
                <a className="button button-light" href="#quick-portfolio">
                  Quick portfolio <ArrowDown size={16} />
                </a>
              </div>
              <p className="hero-footnote">
                A little exploration. A lot of engineering.
              </p>
            </div>
            <div className="hero-landmarks">
              <Link
                href="/projects/clinzo360"
                className="hero-landmark hero-castle"
              >
                <span className="landmark-label">
                  CLINZO360 <ArrowUpRightIcon />
                </span>
                <Image
                  src="/assets/clinzo-castle.webp"
                  alt="Explore Clinzo360 castle"
                  width={420}
                  height={310}
                  sizes="(max-width: 767px) 180px, 30vw"
                />
              </Link>
              <Link
                href="/projects/openforms"
                className="hero-landmark hero-workshop"
              >
                <span className="landmark-label">
                  OPENFORMS <ArrowUpRightIcon />
                </span>
                <Image
                  src="/assets/openforms-workshop.webp"
                  alt="Explore OpenForms workshop"
                  width={290}
                  height={250}
                  sizes="(max-width: 767px) 140px, 22vw"
                />
              </Link>
            </div>
            <div className="hero-player" aria-hidden="true">
              <span className="player-label">
                PLAYER 01<span>▼</span>
              </span>
              <Image
                src="/assets/rohit-avatar.webp"
                alt=""
                width={40}
                height={100}
              />
            </div>
            <div className="static-ground" aria-hidden="true" />
          </>
        )}
        {playing && mobilePlay && !rotateHintDismissed && (
          <div className="rotation-hint">
            <Smartphone size={18} aria-hidden="true" />
            <span>{contentLabels.rotateHint}</span>
            <button
              aria-label={contentLabels.dismissRotateHint}
              onClick={() => {
                setRotateHintDismissed(true);
                focusGame();
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className={playing ? "game-stage" : "game-stage-hidden"}>
          {playing && (
            <GameErrorBoundary onError={onError}>
              <QuestGame
                initialProgress={initialProgress}
                onCollect={onCollect}
                onReady={onReady}
                onInteraction={onInteraction}
                onStatus={setStatus}
                onError={onError}
              />
            </GameErrorBoundary>
          )}
          {playing && !ready && (
            <div className="game-loading" role="status">
              <Gamepad2 size={32} />
              <strong>Preparing your adventure…</strong>
              <p>The portfolio is ready to explore below.</p>
              {mobilePlay ? (
                <button className="text-link" onClick={exit}>
                  {contentLabels.backToPortfolio}
                </button>
              ) : (
                <a
                  href="#quick-portfolio"
                  className="text-link"
                  onClick={quick}
                >
                  Go to the projects <ArrowDown size={16} />
                </a>
              )}
            </div>
          )}
          {playing && ready && paused && !panel && (
            <div className="pause-overlay">
              <span className="pixel">TAKE A BREATHER</span>
              <button
                className="button button-gold"
                onClick={() => {
                  pause(false);
                  focusGame();
                }}
              >
                <Play size={16} /> Resume adventure
              </button>
              <button className="text-link" onClick={exit}>
                Exit game
              </button>
            </div>
          )}
          {playing && ready && status.prompt && !paused && !panel && (
            <button
              className="interaction-prompt"
              onClick={() => handle.current?.interact()}
            >
              <kbd>E</kbd> Explore{" "}
              {checkpoints.find((item) => item.id === status.prompt)?.short}
              <ChevronRight size={16} />
            </button>
          )}
        </div>
        {playing && mobilePlay && (
          <p className="mobile-play-hint">{contentLabels.playHint}</p>
        )}
      </div>
      {playing && (
        <div
          className="quest-progress-strip"
          data-complete={questComplete(progress)}
          data-celebrating={notice?.complete && !panel}
        >
          <strong>
            {questComplete(progress)
              ? `✦ ${questCopy.complete}`
              : `${progress.landmarks.length}/6 ${questCopy.landmarks} · ${progress.tokens.length}/3 ${questCopy.tokens}`}
          </strong>
          <span role="status" aria-live="polite">
            {!panel && notice ? notice.text : questCopy.objective}
          </span>
        </div>
      )}
      <div className="controls-bar" id="game-controls">
        <span>
          <span className="live-dot" />{" "}
          {playing
            ? "YOUR ADVENTURE, YOUR PACE"
            : "A DIFFERENT KIND OF DEVELOPER PORTFOLIO"}
        </span>
        <div className="keyboard-hints">
          <span>
            <kbd>←</kbd> <kbd>→</kbd> MOVE
          </span>
          <span>
            <kbd>SPACE</kbd> JUMP
          </span>
          <span>
            <kbd>E</kbd> INTERACT
          </span>
        </div>
        <span className="touch-hint">
          <Gamepad2 size={15} /> EXPLORE AT YOUR OWN PACE
        </span>
        <span className="controls-extra">
          <Maximize2 size={13} /> BUILT TO EXPLORE
        </span>
      </div>
      {failed && (
        <p className="game-error" role="alert">
          The game couldn’t load. All projects and profile details are available
          below. <button onClick={start}>Try again</button>
        </p>
      )}
      {playing && (ready || mobilePlay) && (
        <div className="play-controls">
          {mobilePlay && (
            <div className="mobile-control-toolbar">
              <button
                className="touch-interact"
                aria-label={contentLabels.interact}
                aria-describedby="explore-hint"
                disabled={!ready || paused || !!panel || !status.prompt}
                onClick={() => handle.current?.interact()}
              >
                {contentLabels.interact}
                <ChevronRight size={17} />
              </button>
              <span id="explore-hint" className="explore-hint">
                {status.prompt
                  ? checkpoints.find((point) => point.id === status.prompt)
                      ?.short
                  : contentLabels.findLandmark}
              </span>
            </div>
          )}
          <QuestJournal
            key={showCheckpoints ? "expanded" : "collapsed"}
            progress={progress}
            expanded={showCheckpoints}
            ready={ready}
            onTravel={(id) => {
              pause(false);
              handle.current?.travel(id);
              setControlsVersion((version) => version + 1);
              setShowCheckpoints(false);
              focusGame();
            }}
            onReset={() => {
              handle.current?.pause(true);
              handle.current = null;
              const fresh = emptyProgress();
              commitProgress(fresh, questCopy.resetDone);
              setInitialProgress(fresh);
              setReady(false);
              pausedRef.current = false;
              setPaused(false);
              setShowCheckpoints(false);
            }}
          />
          <TouchControls
            key={`${controlsVersion}-${ready && !paused && !panel ? "active" : "inactive"}`}
            disabled={!ready || paused || !!panel}
            onTouch={touch}
          />
        </div>
      )}
      {panel && <QuestPanel key={panel} id={panel} onClose={closePanel} />}
    </section>
  );
}

function ArrowUpRightIcon() {
  return <span aria-hidden="true">↗</span>;
}
