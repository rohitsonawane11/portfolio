import Phaser from "phaser";
import {
  checkpoints,
  questTokens,
  type QuestTokenId,
  type CheckpointId,
} from "@/data/portfolio";
import { playerSprite } from "@/lib/player-sprite";
import type {
  QuestCallbacks,
  QuestProgress,
  QuestHandle,
  TouchAction,
} from "@/lib/quest-types";

import { questPlatforms, questCoins } from "@/lib/quest-world";
import { JumpInput } from "@/lib/jump-input";

const WORLD_WIDTH = 5000;

// The character renders 90px tall, and the collision box is held at a fixed
// size in world units rather than derived from the frame. Animation frames vary
// by ~60% in width, so deriving the body from the texture would change the
// collision shape mid-stride — and the platform heights below are tuned to this
// box: they clear the player's head when walking underneath while staying
// inside the jump arc.
const PLAYER_HEIGHT = 90;
const PLAYER_BODY = { width: 22, height: 86 };
const PLAYER_ANIMATIONS = {
  idle: { frames: playerSprite.frames.idle, frameRate: 6, repeat: -1 },
  run: { frames: playerSprite.frames.run, frameRate: 13, repeat: -1 },
  // Jump row, in drawn order: crouch, rise, tuck, landing crouch.
  rise: { frames: [playerSprite.frames.jump[1]], frameRate: 1, repeat: 0 },
  fall: { frames: [playerSprite.frames.jump[2]], frameRate: 1, repeat: 0 },
  land: { frames: [playerSprite.frames.jump[3]], frameRate: 1, repeat: 0 },
} as const;
type PlayerAnimation = keyof typeof PLAYER_ANIMATIONS;
const LANDING_MS = 130;

export class QuestScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private floor = 500;
  private paused = false;
  private muted = true;
  private nearby: CheckpointId | null = null;
  private collected = new Set<number>();
  private touchState = { left: false, right: false, jump: false };
  private jumpInput = new JumpInput();
  private tokens = new Set<QuestTokenId>();
  private discovered = new Set<CheckpointId>();
  private discoveryFlags = new Map<CheckpointId, Phaser.GameObjects.Text>();
  private position = 160;
  private audioContext?: AudioContext;
  private lastStatus = "";
  private reducedMotion: boolean;
  private wasGrounded = true;
  private landingUntil = 0;

  constructor(
    private callbacks: QuestCallbacks,
    initialProgress: QuestProgress,
  ) {
    super("RohitQuest");
    this.collected = new Set(initialProgress.coins);
    this.tokens = new Set(initialProgress.tokens);
    this.discovered = new Set(initialProgress.landmarks);
    const resume = checkpoints.find(
      ({ id }) => id === initialProgress.lastLandmark,
    );
    this.position = resume ? resume.x - 85 : 160;
    this.reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  }

  preload() {
    this.load.image("landscape", "/assets/world-background.webp");
    this.load.spritesheet(playerSprite.key, playerSprite.url, {
      frameWidth: playerSprite.frameWidth,
      frameHeight: playerSprite.frameHeight,
    });
    this.load.image("castle", "/assets/clinzo-castle.webp");
    this.load.image("workshop", "/assets/openforms-workshop.webp");
    this.load.on("loaderror", () => this.callbacks.onError());
  }

  create() {
    const viewportWidth = this.scale.width;
    const viewportHeight = this.scale.height;
    // Keep the same world-space jump arc in short landscape viewports.
    const zoom = Math.min(1, viewportHeight / 470, viewportWidth / 640);
    const width = viewportWidth / zoom;
    const height = viewportHeight / zoom;
    this.cameras.main.setZoom(zoom);
    this.floor = height - 62;
    this.lastStatus = "";
    this.nearby = null;
    this.jumpInput.clear();
    this.paused = false;
    this.wasGrounded = true;
    this.landingUntil = 0;
    this.touchState = { left: false, right: false, jump: false };
    this.physics.world.setBounds(0, -300, WORLD_WIDTH, height + 300);
    const background = this.add
      .image(viewportWidth / 2, viewportHeight / 2, "landscape")
      .setScrollFactor(0);
    background.setScale(
      Math.max(width / background.width, height / background.height),
    );
    this.add
      .rectangle(
        viewportWidth / 2,
        viewportHeight / 2,
        width,
        height,
        0xc8efff,
        0.1,
      )
      .setScrollFactor(0);

    const ground = this.add.graphics();
    ground.fillStyle(0x936344).fillRect(0, this.floor, WORLD_WIDTH, 70);
    ground.fillStyle(0x6c4838).fillRect(0, this.floor + 20, WORLD_WIDTH, 7);
    ground.fillStyle(0x246447).fillRect(0, this.floor, WORLD_WIDTH, 12);
    ground.fillStyle(0x65ce62).fillRect(0, this.floor, WORLD_WIDTH, 5);
    for (let x = 0; x < WORLD_WIDTH; x += 28) {
      ground.fillStyle(0xc08b57).fillRect(x + 5, this.floor + 36, 7, 6);
      ground.fillStyle(0x4d9d49).fillRect(x, this.floor + 5, 15, 9);
    }
    this.discoveryFlags.clear();
    const platforms = this.physics.add.staticGroup();
    const groundBody = this.add
      .rectangle(WORLD_WIDTH / 2, this.floor + 35, WORLD_WIDTH, 70)
      .setVisible(false);
    platforms.add(groundBody);
    for (const { x, rise } of questPlatforms) {
      const y = this.floor - rise;
      const platform = this.add
        .rectangle(x, y, 140, 20, 0x9b704c)
        .setStrokeStyle(3, 0x425d39);
      this.add.rectangle(x, y - 10, 146, 8, 0x65c868);
      platforms.add(platform);
    }

    for (const checkpoint of checkpoints) {
      const flag = this.add
        .text(checkpoint.x + 70, this.floor - 125, "✓", {
          fontFamily: "sans-serif",
          fontSize: "24px",
          color: "#fff1a5",
          backgroundColor: "#173825",
          padding: { x: 5, y: 2 },
        })
        .setDepth(6)
        .setVisible(this.discovered.has(checkpoint.id));
      this.discoveryFlags.set(checkpoint.id, flag);
      if (checkpoint.id === "clinzo360" || checkpoint.id === "openforms") {
        const building = this.add
          .image(
            checkpoint.x,
            this.floor + 1,
            checkpoint.id === "clinzo360" ? "castle" : "workshop",
          )
          .setOrigin(0.5, 1);
        building.setScale(
          Math.min(360 / building.width, (height * 0.58) / building.height),
        );
        building
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", () => this.activate(checkpoint.id));
      } else {
        this.add.rectangle(checkpoint.x, this.floor - 28, 11, 56, 0x654d35);
        const sign = this.add
          .rectangle(checkpoint.x, this.floor - 74, 166, 64, 0xf9edd0)
          .setStrokeStyle(4, 0x74513c);
        sign
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", () => this.activate(checkpoint.id));
        this.add
          .text(
            checkpoint.x,
            this.floor - 74,
            checkpoint.short.toUpperCase() + " →",
            {
              fontFamily: '"Press Start 2P", monospace',
              fontSize: "11px",
              color: "#273b40",
            },
          )
          .setOrigin(0.5);
      }
      this.add
        .text(checkpoint.x, this.floor + 30, checkpoint.label.toUpperCase(), {
          fontFamily: '"Press Start 2P", monospace',
          fontSize: "9px",
          color: "#fff3d4",
        })
        .setOrigin(0.5);
    }

    for (const [index, name] of [
      "NestJS",
      "TypeScript",
      "PostgreSQL",
      "Docker",
      "AWS",
      "Next.js",
    ].entries()) {
      const x = 760 + (index % 3) * 145;
      const y = this.floor - 205 - Math.floor(index / 3) * 56;
      const badge = this.add
        .rectangle(x, y, 130, 38, 0x102842, 0.96)
        .setStrokeStyle(2, 0xc6ead1);
      badge
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => this.activate("skills"));
      this.add
        .text(x, y, name, {
          fontFamily: "monospace",
          fontSize: "15px",
          color: "#fff9e8",
        })
        .setOrigin(0.5);
    }

    this.registerAnimations();
    this.player = this.physics.add.sprite(
      this.position,
      this.floor - 46,
      playerSprite.key,
    );
    const scale = PLAYER_HEIGHT / playerSprite.characterHeight;
    this.player.setScale(scale).setDepth(5).setCollideWorldBounds(true);
    // Arcade multiplies the size it is given by the sprite's scale, so divide
    // through to land on the world-space box named by PLAYER_BODY. The box sits
    // centred on the frame and rests on the sheet's shared foot baseline.
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const bodyWidth = PLAYER_BODY.width / scale;
    const bodyHeight = PLAYER_BODY.height / scale;
    body
      .setSize(bodyWidth, bodyHeight, false)
      .setOffset(
        playerSprite.frameWidth / 2 - bodyWidth / 2,
        playerSprite.baselineY - bodyHeight,
      );
    this.physics.add.collider(this.player, platforms);
    const coins = this.physics.add.staticGroup();
    for (const { id, x, rise } of questCoins) {
      if (this.collected.has(id)) continue;
      const coin = this.add
        .rectangle(x, this.floor - rise, 13, 19, 0xf8c84e)
        .setStrokeStyle(3, 0x8a5e28)
        .setData("coinId", id);
      coins.add(coin);
    }
    this.physics.add.overlap(this.player, coins, (_player, item) => {
      const coin = item as Phaser.GameObjects.Rectangle;
      const id = coin.getData("coinId") as number;
      if (this.collected.has(id)) return;
      this.collected.add(id);
      this.pickupEffect(coin.x, coin.y, 0xffdf70);
      coin.destroy();
      this.playChime();
      this.callbacks.onCollect({ kind: "coin", id });
    });
    const tokens = this.physics.add.staticGroup();
    for (const token of questTokens) {
      if (this.tokens.has(token.id)) continue;
      const platform = questPlatforms.find(({ x }) => x === token.platformX)!;
      const gem = this.add
        .star(platform.x, this.floor - platform.rise - 42, 4, 10, 23, 0x86f2e1)
        .setStrokeStyle(3, 0x124a50)
        .setDepth(6)
        .setData("tokenId", token.id);
      tokens.add(gem);
    }
    this.physics.add.overlap(this.player, tokens, (_player, item) => {
      const gem = item as Phaser.GameObjects.Star;
      const id = gem.getData("tokenId") as QuestTokenId;
      if (this.tokens.has(id)) return;
      this.tokens.add(id);
      this.pickupEffect(gem.x, gem.y, 0x86f2e1);
      gem.destroy();
      this.playChime(880);
      this.callbacks.onCollect({ kind: "token", id });
    });

    const keyboard = this.input.keyboard!;
    this.keys = keyboard.addKeys(
      { left: "LEFT", right: "RIGHT", a: "A", d: "D" },
      false,
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    // Momentary actions listen for the DOM event rather than polling JustDown:
    // Phaser clears a key's just-down flag on keyup, so a tap whose keydown and
    // keyup land in the same frame is otherwise swallowed entirely.
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (!this.paused && !event.repeat) this.jumpInput.press(this.time.now);
    });
    const interact = () => {
      if (this.nearby) this.activate(this.nearby);
    };
    keyboard.on("keydown-E", interact);
    keyboard.on("keydown-ENTER", interact);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, height);
    this.cameras.main.startFollow(
      this.player,
      true,
      this.reducedMotion ? 1 : 0.12,
      1,
    );
    this.cameras.main.setDeadzone(width * 0.32, height);

    const handle: QuestHandle = {
      discover: (id) => {
        if (this.discovered.has(id)) return;
        this.discovered.add(id);
        const flag = this.discoveryFlags.get(id);
        flag?.setVisible(true);
        if (flag) this.pickupEffect(flag.x, flag.y, 0xffdf70);
        this.playChime(780);
      },
      travel: (id) => {
        const checkpoint = checkpoints.find((item) => item.id === id);
        if (!checkpoint) return;
        this.jumpInput.clear();
        this.input.keyboard?.resetKeys();
        this.touchState = { left: false, right: false, jump: false };
        this.player
          .setPosition(checkpoint.x - 85, this.floor - 50)
          .setVelocity(0);
        this.cameras.main.centerOn(this.player.x, height / 2);
      },
      pause: (paused) => {
        this.paused = paused;
        this.jumpInput.clear();
        this.player.setVelocityX(0);
        this.input.keyboard?.resetKeys();
        this.touchState = { left: false, right: false, jump: false };
        if (paused) {
          this.physics.pause();
          this.player.anims.pause();
        } else {
          this.physics.resume();
          this.player.anims.resume();
        }
      },
      mute: (muted) => {
        this.muted = muted;
      },
      touch: (action: TouchAction, pressed) => {
        // Like keyboard taps, touch taps may begin and end between frames.
        // Queue the press so pointerup cannot swallow a quick jump.
        if (action === "jump") {
          if (pressed && !this.paused) this.jumpInput.press(this.time.now);
          return;
        }
        this.touchState[action] = pressed;
      },
      interact: () => {
        if (this.nearby) this.activate(this.nearby);
      },
    };
    this.callbacks.onReady(handle);
    // Phaser emits `resize` even when the dimensions are unchanged. Restarting on
    // those drops any movement key the player is currently holding, so only rebuild
    // the scene when the layout genuinely changed.
    let lastWidth = viewportWidth;
    let lastHeight = viewportHeight;
    const onResize = () => {
      if (this.scale.width === lastWidth && this.scale.height === lastHeight)
        return;
      lastWidth = this.scale.width;
      lastHeight = this.scale.height;
      this.position = this.player.x;
      this.scene.restart();
    };
    this.scale.on("resize", onResize);
    this.events.once("shutdown", () => {
      this.scale.off("resize", onResize);
      void this.audioContext?.close();
      this.audioContext = undefined;
    });
  }

  /**
   * Animations live on the game-level animation manager, not the scene, and
   * create() re-runs on every scene.restart(), so re-registering would warn
   * once per resize.
   */
  private registerAnimations() {
    for (const [name, config] of Object.entries(PLAYER_ANIMATIONS)) {
      const key = `player-${name}`;
      if (this.anims.exists(key)) continue;
      this.anims.create({
        key,
        frames: config.frames.map((frame) => ({
          key: playerSprite.key,
          frame,
        })),
        frameRate: config.frameRate,
        repeat: config.repeat,
      });
    }
  }

  private playAnimation(name: PlayerAnimation) {
    // Reduced motion keeps the informative poses — a jump still reads as a jump
    // — but drops the decorative looping cycles for a single held frame.
    if (this.reducedMotion && (name === "idle" || name === "run")) {
      this.player.anims.stop();
      this.player.setFrame(playerSprite.frames.idle[0]);
      return;
    }
    this.player.play(`player-${name}`, true);
  }

  private activate(id: CheckpointId) {
    if (this.paused) return;
    this.callbacks.onInteraction(id);
  }

  private pickupEffect(x: number, y: number, color: number) {
    if (this.reducedMotion) return;
    for (let i = 0; i < 6; i++) {
      const spark = this.add.rectangle(x, y, 5, 5, color).setDepth(8);
      const angle = (i / 6) * Math.PI * 2;
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * 34,
        y: y + Math.sin(angle) * 34,
        alpha: 0,
        duration: 420,
        onComplete: () => spark.destroy(),
      });
    }
  }

  private playChime(frequency = 660) {
    if (this.muted) return;
    try {
      this.audioContext ??= new AudioContext();
      void this.audioContext.resume();
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(
        frequency,
        this.audioContext.currentTime,
      );
      oscillator.frequency.exponentialRampToValueAtTime(
        frequency * 1.5,
        this.audioContext.currentTime + 0.1,
      );
      gain.gain.setValueAtTime(0.045, this.audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        this.audioContext.currentTime + 0.16,
      );
      oscillator.connect(gain).connect(this.audioContext.destination);
      oscillator.start();
      oscillator.stop(this.audioContext.currentTime + 0.17);
    } catch {
      /* Sound is optional; gameplay remains usable without Web Audio. */
    }
  }

  update(time: number) {
    if (!this.player || this.paused) return;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const left =
      this.keys.left.isDown || this.keys.a.isDown || this.touchState.left;
    const right =
      this.keys.right.isDown || this.keys.d.isDown || this.touchState.right;
    this.player.setVelocityX(left ? -260 : right ? 260 : 0);
    if (left || right) this.player.setFlipX(left);
    if (this.jumpInput.update(time, body.blocked.down)) {
      this.player.setVelocityY(-600);
    }

    // The sheet is drawn facing right; setFlipX above covers the other way.
    const grounded = body.blocked.down;
    if (grounded && !this.wasGrounded) this.landingUntil = time + LANDING_MS;
    this.wasGrounded = grounded;
    this.playAnimation(
      !grounded
        ? body.velocity.y < 0
          ? "rise"
          : "fall"
        : time < this.landingUntil
          ? "land"
          : left || right
            ? "run"
            : "idle",
    );
    this.nearby =
      checkpoints.find((point) => Math.abs(point.x - this.player.x) < 165)
        ?.id ?? null;
    const checkpoint =
      [...checkpoints]
        .reverse()
        .find((point) => this.player.x >= point.x - 260) ?? checkpoints[0];
    const status = {
      coins: this.collected.size,
      checkpoint: checkpoint.label,
      prompt: this.nearby,
    };
    const serialized = JSON.stringify(status);
    if (serialized !== this.lastStatus) {
      this.callbacks.onStatus(status);
      this.lastStatus = serialized;
    }
    // Observable semantic state is also useful for browser smoke tests.
    this.game.canvas.dataset.playerX = String(Math.round(this.player.x));
    this.game.canvas.dataset.playerY = String(Math.round(this.player.y));
    this.game.canvas.dataset.grounded = String(body.blocked.down);
    this.game.canvas.dataset.anim =
      this.player.anims.currentAnim?.key.replace("player-", "") ?? "none";
    this.game.canvas.dataset.tokens = String(this.tokens.size);
    this.game.canvas.dataset.discoveries = String(this.discovered.size);
    this.game.canvas.dataset.playerVy = String(Math.round(body.velocity.y));
    this.game.canvas.dataset.floor = String(this.floor);
    this.game.canvas.dataset.frame = String(this.player.frame.name);
  }
}
