import { TerminalBuffer, truncateText, type RGB } from "./canvas.ts";
import { shortenPath } from "./heuristics.ts";
import type { RexBackend } from "./rex.ts";
import { SoundEngine } from "./sound.ts";
import {
  DOG_PALETTE,
  DUCK_PALETTES,
  GRASS_PALETTE,
  NES,
  SPRITE_BUSH,
  SPRITE_DOG_HOLD,
  SPRITE_DOG_LAUGH_1,
  SPRITE_DOG_LAUGH_2,
  SPRITE_DUCK_FALL_1,
  SPRITE_DUCK_FALL_2,
  SPRITE_DUCK_FLY_DOWN,
  SPRITE_DUCK_FLY_MID,
  SPRITE_DUCK_FLY_UP,
  SPRITE_DUCK_HIT,
  SPRITE_GRASS_TILE,
  SPRITE_MINI_DUCK_DOWN,
  SPRITE_MINI_DUCK_UP,
  SPRITE_UNICORN,
  UNICORN_PALETTE,
} from "./sprites.ts";
import type { DuckVariant, FilterMode, GridDensity, SessionInfo } from "./types.ts";

interface CardRect {
  sessionId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  index: number;
}

interface FeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ch: string;
  color: RGB;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: RGB;
  life: number;
  maxLife: number;
}

interface FallingDuckAnim {
  sessionId: string;
  label: string;
  variant: DuckVariant;
  points: number;
  x: number;
  y: number;
  startY: number;
  phase: "hit" | "fall";
  elapsedMs: number;
  playedFallSfx: boolean;
}

interface DogAnim {
  mode: "hold" | "laugh";
  caption: string;
  x: number;
  elapsedMs: number;
  durationMs: number;
}

interface AmbientDuck {
  x: number;
  y: number;
  vx: number;
  variant: DuckVariant;
  wingPhase: number;
}

interface FilterTabRect {
  mode: FilterMode;
  x0: number;
  x1: number;
}

export interface TuiOptions {
  backend: RexBackend;
  dryRun: boolean;
  muted: boolean;
  initialGrid: GridDensity;
}

const FILTER_ORDER: FilterMode[] = ["all", "stale", "auto", "idle", "active"];
const FILTER_LABELS: Record<FilterMode, string> = {
  all: "All",
  stale: "Stale",
  auto: "Auto",
  idle: "Idle",
  active: "Active",
};

export class StuckHuntTui {
  private backend: RexBackend;
  private sound: SoundEngine;
  private dryRun: boolean;
  private grid: GridDensity;
  private prevMultiGrid: 2 | 3 | 4 = 3;
  private filter: FilterMode = "all";
  private page = 0;
  private selectedIdx = 0;

  private sessions: SessionInfo[] = [];
  private cardRects: CardRect[] = [];
  private filterTabs: FilterTabRect[] = [];
  private width = process.stdout.columns || 120;
  private height = process.stdout.rows || 36;

  private running = false;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = Date.now();
  private frameCounter = 0;

  // Game stats
  private score = 0;
  private killedCount = 0;
  private hitHistory: Array<"hit" | "miss"> = [];
  private shells = 3;
  private toastMsg = "";
  private toastColor: RGB = NES.yellow;
  private toastUntilMs = 0;

  // Animations
  private zapperFlashUntilMs = 0;
  private zapperTargetId: string | null = null;
  private fallingDucks: FallingDuckAnim[] = [];
  private feathers: FeatherParticle[] = [];
  private floatingTexts: FloatingText[] = [];
  private dog: DogAnim | null = null;
  private ambientDuck: AmbientDuck | null = null;
  private nextIdleTauntAtMs = Date.now() + 18_000;

  // Modals
  private modal: "none" | "help" | "rename" | "credits" = "none";
  private renameValue = "";
  private renameSessionId: string | null = null;
  private zoomScroll = 0;
  private creditsElapsedMs = 0;

  // Background hydration queue
  private hydratingCount = 0;
  private autoRenameChecked = false;
  private destroyed = false;
  private dirty = true;

  constructor(opts: TuiOptions) {
    this.backend = opts.backend;
    this.dryRun = opts.dryRun;
    this.grid = opts.initialGrid;
    this.prevMultiGrid = opts.initialGrid === 1 ? 3 : opts.initialGrid;
    this.sound = new SoundEngine(opts.muted);
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.sound.init();

    this.enterAltScreen();
    this.setupInput();
    this.setupResize();

    this.setToast(
      this.dryRun
        ? "DRY-RUN MODE — Safe practice! Press [d] for Live Fire."
        : "LIVE FIRE — Click or press Space to hunt stale Rex sessions!",
      this.dryRun ? NES.cyan : NES.yellow,
      4000,
    );

    // Spawn an ambient flying duck across the top during launch
    this.spawnAmbientDuck();

    // Start render loop (30fps)
    this.lastTickMs = Date.now();
    this.tickTimer = setInterval(() => this.tick(), 33);

    // Load sessions asynchronously
    await this.refreshSessions();

    // Keep alive until quit
    await new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (!this.running) {
          clearInterval(check);
          resolve();
        }
      }, 50);
    });
  }

  private enterAltScreen(): void {
    process.stdout.write(
      "\x1b[?1049h" + // Alternate screen buffer
        "\x1b[?25l" + // Hide cursor
        "\x1b[?1000h" + // Mouse button tracking
        "\x1b[?1002h" + // Mouse drag tracking
        "\x1b[?1003h" + // Mouse motion tracking (crosshair!)
        "\x1b[?1006h", // SGR extended mouse coordinates
    );
  }

  private leaveAltScreen(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    process.stdout.write(
      "\x1b[?1006l" +
        "\x1b[?1003l" +
        "\x1b[?1002l" +
        "\x1b[?1000l" +
        "\x1b[?25h" +
        "\x1b[0m" +
        "\x1b[?1049l",
    );
    if (process.stdin.isTTY) {
      try {
        process.stdin.setRawMode(false);
      } catch {
        // ignore
      }
    }
    process.stdin.pause();
  }

  private quit(): void {
    this.running = false;
    this.sound.stopMusic();
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.leaveAltScreen();
  }

  private setupResize(): void {
    process.stdout.on("resize", () => {
      this.width = process.stdout.columns || 120;
      this.height = process.stdout.rows || 36;
      this.dirty = true;
    });
  }

  private setupInput(): void {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.resume();
    process.stdin.setEncoding("utf8");

    const onExit = () => this.quit();
    process.on("SIGINT", onExit);
    process.on("SIGTERM", onExit);

    process.stdin.on("data", (chunk: string) => {
      this.handleRawInput(chunk);
    });
  }

  private async refreshSessions(): Promise<void> {
    try {
      const existingShields = new Set(
        this.sessions.filter((s) => s.shielded).map((s) => s.sessionId),
      );
      const list = await this.backend.listSessions();
      for (const s of list) {
        if (existingShields.has(s.sessionId)) {
          s.shielded = true;
        }
      }
      // Sort: stale/auto-named & oldest first, current session last
      this.sessions = list.sort((a, b) => {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? 1 : -1;
        if (a.staleScore !== b.staleScore) return b.staleScore - a.staleScore;
        return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
      });
      this.clampSelection();
      this.dirty = true;
      this.pumpHydration();
    } catch (err) {
      this.setToast(
        `Error loading Rex sessions: ${err instanceof Error ? err.message : String(err)}`,
        NES.red,
        6000,
      );
    }
  }

  private pumpHydration(): void {
    const MAX_CONCURRENCY = 4;
    if (this.hydratingCount >= MAX_CONCURRENCY) return;

    // Prioritize visible page first (plus current auto-named session for quick auto-rename), then remaining sessions
    const visible = this.getPageSessions();
    const currentAuto = !this.autoRenameChecked
      ? this.sessions.filter((s) => s.isCurrent && s.isAutoNamed && !s.hydrated && !s.hydrating && !s.killed)
      : [];
    const candidates = [
      ...currentAuto,
      ...visible.filter((s) => !s.hydrated && !s.hydrating && !s.killed),
      ...this.sessions.filter((s) => !s.hydrated && !s.hydrating && !s.killed),
    ];

    const seen = new Set<string>();
    for (const s of candidates) {
      if (this.hydratingCount >= MAX_CONCURRENCY) break;
      if (seen.has(s.sessionId)) continue;
      seen.add(s.sessionId);

      s.hydrating = true;
      this.hydratingCount++;
      this.backend
        .hydrateSession(s)
        .then((hydrated) => {
          const idx = this.sessions.findIndex((x) => x.sessionId === s.sessionId);
          if (idx !== -1 && !this.sessions[idx]!.killed) {
            const prev = this.sessions[idx]!;
            const merged: SessionInfo = {
              ...hydrated,
              shielded: prev.shielded,
              confirmArmed: prev.confirmArmed,
              dying: prev.dying,
              killed: prev.killed,
            };
            this.sessions[idx] = merged;
            if (merged.isCurrent) {
              void this.maybeAutoRenameCurrent(merged);
            }
          }
          this.dirty = true;
        })
        .catch(() => {
          s.hydrating = false;
          s.hydrated = true;
        })
        .finally(() => {
          this.hydratingCount--;
          if (this.running) {
            this.pumpHydration();
          }
        });
    }
  }

  private async maybeAutoRenameCurrent(session: SessionInfo): Promise<void> {
    if (this.autoRenameChecked || this.dryRun || this.backend.isDemo) return;
    this.autoRenameChecked = true;
    if (!session.isCurrent || !session.isAutoNamed || session.blockCount > 1) return;
    const alreadyTaken = this.sessions.some(
      (s) => !s.killed && s.sessionId !== session.sessionId && s.label === "stuckhunt",
    );
    if (alreadyTaken) return;

    const res = await this.backend.renameSession(session.sessionId, "stuckhunt");
    if (res.ok) {
      session.label = "stuckhunt";
      session.isAutoNamed = false;
      this.dirty = true;
    }
  }

  private getFilteredSessions(mode = this.filter): SessionInfo[] {
    const alive = this.sessions.filter((s) => !s.killed);
    switch (mode) {
      case "stale":
        return alive.filter(
          (s) => s.status === "exited" || s.status === "stale" || s.staleScore >= 60,
        );
      case "auto":
        return alive.filter((s) => s.isAutoNamed);
      case "idle":
        return alive.filter((s) => s.status === "idle" || s.status === "stale" || s.status === "exited");
      case "active":
        return alive.filter((s) => s.status === "active");
      case "all":
      default:
        return alive;
    }
  }

  private perPage(): number {
    return this.grid * this.grid;
  }

  private totalPages(): number {
    const count = this.getFilteredSessions().length;
    return Math.max(1, Math.ceil(count / this.perPage()));
  }

  private getPageSessions(): SessionInfo[] {
    const filtered = this.getFilteredSessions();
    const start = this.page * this.perPage();
    return filtered.slice(start, start + this.perPage());
  }

  private clampSelection(): void {
    const pages = this.totalPages();
    if (this.page >= pages) this.page = Math.max(0, pages - 1);
    const pageItems = this.getPageSessions();
    if (pageItems.length === 0) {
      this.selectedIdx = 0;
    } else if (this.selectedIdx >= pageItems.length) {
      this.selectedIdx = pageItems.length - 1;
    } else if (this.selectedIdx < 0) {
      this.selectedIdx = 0;
    }
  }

  private getSelectedSession(): SessionInfo | null {
    const items = this.getPageSessions();
    return items[this.selectedIdx] ?? null;
  }

  private setToast(msg: string, color: RGB = NES.yellow, durationMs = 2800): void {
    this.toastMsg = msg;
    this.toastColor = color;
    this.toastUntilMs = Date.now() + durationMs;
    this.dirty = true;
  }

  private spawnAmbientDuck(): void {
    const variants: DuckVariant[] = ["green", "red", "blue"];
    const variant = variants[Math.floor(Math.random() * variants.length)]!;
    const fromLeft = Math.random() > 0.5;
    this.ambientDuck = {
      x: fromLeft ? -14 : this.width + 2,
      y: 2,
      vx: fromLeft ? 22 : -22,
      variant,
      wingPhase: 0,
    };
  }

  private scheduleNextIdleTaunt(now = Date.now()): void {
    this.nextIdleTauntAtMs = now + 18_000 + Math.floor(Math.random() * 14_000);
  }

  private pickIdleTaunt(): string {
    const stale = this.getFilteredSessions("stale");
    const taunts: string[] = [
      "HEHEHE! Pull the trigger!",
      "Still thinking about it? HEHE!",
    ];
    if (stale.length > 0) {
      const victim = stale[Math.floor(Math.random() * stale.length)]!;
      taunts.push(`HEHE! ${stale.length} stale ducks waiting!`);
      taunts.push(`Still hoarding ${victim.label}?`);
    }
    if (this.dryRun && !this.backend.isDemo) {
      taunts.push("Dry-run? Play for keeps! HEHE!");
    }
    return taunts[Math.floor(Math.random() * taunts.length)]!;
  }

  private triggerDog(
    mode: "hold" | "laugh",
    caption: string,
    x?: number,
    silent = false,
  ): void {
    const spriteW = mode === "hold" ? SPRITE_DOG_HOLD.width : SPRITE_DOG_LAUGH_1.width;
    const clampedX = Math.max(
      2,
      Math.min(this.width - spriteW - 2, Math.floor(x ?? this.width / 2 - spriteW / 2)),
    );
    this.dog = {
      mode,
      caption,
      x: clampedX,
      elapsedMs: 0,
      durationMs: mode === "hold" ? 2100 : 1850,
    };
    this.scheduleNextIdleTaunt();
    if (!silent) {
      this.sound.play(mode === "hold" ? "fanfare" : "laugh");
    }
    this.dirty = true;
  }

  private spawnFeathers(cx: number, cy: number, variant: DuckVariant): void {
    const pal = DUCK_PALETTES[variant];
    const colors: RGB[] = [
      (pal.H as RGB) ?? NES.green,
      (pal.W as RGB) ?? NES.orange,
      (pal.B as RGB) ?? NES.yellow,
      NES.white,
    ];
    const glyphs = ["*", "~", "·", "•", "✦", "`"];
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.4;
      const speed = 10 + Math.random() * 18;
      this.feathers.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.55 - 4,
        ch: glyphs[i % glyphs.length]!,
        color: colors[i % colors.length]!,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  }

  private async shootSession(session: SessionInfo, rect?: CardRect): Promise<void> {
    if (session.dying || session.killed) return;

    const now = Date.now();
    this.zapperFlashUntilMs = now + 95;
    this.zapperTargetId = session.sessionId;
    this.shells = this.shells <= 1 ? 3 : this.shells - 1;
    this.scheduleNextIdleTaunt(now);
    this.dirty = true;

    const cx = rect ? rect.x + Math.floor(rect.w / 2) : Math.floor(this.width / 2);
    const cy = rect ? rect.y + Math.floor(rect.h / 2) : Math.floor(this.height / 2);

    // 1. Shielded / current session -> ricochet + laughing dog!
    if (session.shielded) {
      this.sound.play("shield");
      this.hitHistory.push("miss");
      if (this.hitHistory.length > 10) this.hitHistory.shift();
      this.floatingTexts.push({
        x: cx - 5,
        y: cy,
        text: "🔒 SHIELDED!",
        color: NES.cyan,
        life: 0,
        maxLife: 1.0,
      });
      const reason = session.isCurrent
        ? "That's THIS session! [s] to unshield"
        : `${session.label} is shielded! [s] to unlock`;
      this.setToast(reason, NES.cyan, 2600);
      setTimeout(() => {
        if (this.running) this.triggerDog("laugh", `HAHA! ${session.label} is shielded!`, cx - 8);
      }, 150);
      return;
    }

    // 2. Active foreground process -> double-tap confirmation guard!
    if (session.status === "active" && !session.confirmArmed) {
      this.sound.play("quack");
      session.confirmArmed = true;
      this.floatingTexts.push({
        x: cx - 7,
        y: cy,
        text: "⚠ SHOOT AGAIN!",
        color: NES.yellow,
        life: 0,
        maxLife: 1.2,
      });
      this.setToast(
        `ACTIVE (${session.foregroundName ?? "busy"})! Shoot again to kill ${session.label}, or move away.`,
        NES.orange,
        3500,
      );
      return;
    }

    // 3. FIRE! Classic Zapper shot!
    this.sound.play("shot");
    session.confirmArmed = false;
    session.dying = true;

    // Execute real kill unless dry-run
    if (!this.dryRun) {
      const res = await this.backend.killSession(session.sessionId);
      if (!res.ok) {
        session.dying = false;
        this.setToast(`Kill failed: ${res.error ?? "unknown error"}`, NES.red, 4000);
        this.triggerDog("laugh", "MISS! Rex refused kill", cx - 8);
        return;
      }
    }

    // Score & animations!
    this.score += session.points;
    this.killedCount++;
    this.hitHistory.push("hit");
    if (this.hitHistory.length > 10) this.hitHistory.shift();

    this.spawnFeathers(cx, cy, session.duckVariant);
    this.floatingTexts.push({
      x: cx - 3,
      y: Math.max(3, cy - 1),
      text: `+${session.points}`,
      color: NES.yellow,
      life: 0,
      maxLife: 1.1,
    });

    this.fallingDucks.push({
      sessionId: session.sessionId,
      label: session.label,
      variant: session.duckVariant,
      points: session.points,
      x: cx - Math.floor(SPRITE_DUCK_HIT.width / 2),
      y: Math.max(3, cy - 4),
      startY: Math.max(3, cy - 4),
      phase: "hit",
      elapsedMs: 0,
      playedFallSfx: false,
    });

    this.setToast(
      this.dryRun
        ? `[DRY-RUN] Bagged ${session.label}! (+${session.points})`
        : `💥 Killed ${session.label}! (+${session.points})`,
      NES.green,
      2500,
    );
  }

  private disarmOtherSessions(keepId?: string): void {
    let disarmedAny = false;
    for (const s of this.sessions) {
      if (s.confirmArmed && s.sessionId !== keepId) {
        s.confirmArmed = false;
        disarmedAny = true;
      }
    }
    if (disarmedAny) {
      this.triggerDog("laugh", "Chicken! Spared an active duck!");
    }
  }

  private async jumpToSelected(): Promise<void> {
    const s = this.getSelectedSession();
    if (!s) return;
    const res = await this.backend.selectSessionInApp(s.sessionId);
    if (this.backend.isDemo) {
      this.setToast(res.message, NES.orange, 3500);
      return;
    }
    this.setToast(
      res.ok ? `↗ Switched Rex to ${s.label}` : `Jump failed: ${res.message}`,
      res.ok ? NES.cyan : NES.red,
      3000,
    );
  }

  private openRenameModal(): void {
    const s = this.getSelectedSession();
    if (!s) return;
    this.modal = "rename";
    this.renameSessionId = s.sessionId;
    this.renameValue = s.label;
    this.dirty = true;
  }

  private async commitRename(): Promise<void> {
    const id = this.renameSessionId;
    const label = this.renameValue.trim();
    this.modal = "none";
    this.renameSessionId = null;
    if (!id || !label) return;

    const s = this.sessions.find((x) => x.sessionId === id);
    if (!s || s.label === label) return;

    if (!this.dryRun) {
      const res = await this.backend.renameSession(id, label);
      if (!res.ok) {
        this.setToast(`Rename failed: ${res.error}`, NES.red, 3500);
        return;
      }
    }
    s.label = label;
    s.isAutoNamed = false;
    this.setToast(
      this.dryRun ? `[DRY-RUN] Renamed to "${label}"` : `✏ Renamed session to "${label}"`,
      NES.green,
      2600,
    );
    this.dirty = true;
  }

  // ============================================================================
  // Input Handling (Keyboard + SGR Mouse)
  // ============================================================================

  private handleRawInput(chunk: string): void {
    // Parse SGR mouse sequences: \x1b[<btn;col;rowM or m
    let i = 0;
    while (i < chunk.length) {
      if (chunk.startsWith("\x1b[<", i)) {
        const match = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/.exec(chunk.slice(i));
        if (match) {
          const btn = Number(match[1]);
          const col = Number(match[2]) - 1;
          const row = Number(match[3]) - 1;
          const isPress = match[4] === "M";
          this.handleMouse(btn, col, row, isPress);
          i += match[0].length;
          continue;
        }
      }

      // Arrow keys & special escape sequences
      if (chunk[i] === "\x1b") {
        const rest = chunk.slice(i);
        if (rest.startsWith("\x1b[A")) {
          this.handleKey("up");
          i += 3;
          continue;
        }
        if (rest.startsWith("\x1b[B")) {
          this.handleKey("down");
          i += 3;
          continue;
        }
        if (rest.startsWith("\x1b[C")) {
          this.handleKey("right");
          i += 3;
          continue;
        }
        if (rest.startsWith("\x1b[D")) {
          this.handleKey("left");
          i += 3;
          continue;
        }
        if (rest.startsWith("\x1b[5~")) {
          this.handleKey("pageup");
          i += 4;
          continue;
        }
        if (rest.startsWith("\x1b[6~")) {
          this.handleKey("pagedown");
          i += 4;
          continue;
        }
        if (rest.length === 1 || rest[1] !== "[") {
          this.handleKey("escape");
          i += 1;
          continue;
        }
      }

      const ch = chunk[i]!;
      if (ch === "\x03") {
        this.quit();
        return;
      }
      if (ch === "\r" || ch === "\n") {
        this.handleKey("enter");
      } else if (ch === "\x7f" || ch === "\b") {
        this.handleKey("backspace");
      } else if (ch === "\t") {
        this.handleKey("tab");
      } else {
        this.handleKey(ch);
      }
      i++;
    }
  }

  private handleMouse(btn: number, col: number, row: number, isPress: boolean): void {
    if (this.modal !== "none") {
      if (isPress && btn === 0) {
        if (this.modal === "help") {
          this.modal = "none";
          this.dirty = true;
        } else if (this.modal === "credits") {
          this.closeCredits();
        }
      }
      return;
    }

    // Scroll wheel: scroll capture in 1x1 zoom, or flip pages in multi-up grid
    if (isPress && btn === 64) {
      if (this.grid === 1) {
        this.scrollZoom(3);
      } else {
        this.changePage(-1);
      }
      return;
    }
    if (isPress && btn === 65) {
      if (this.grid === 1) {
        this.scrollZoom(-3);
      } else {
        this.changePage(1);
      }
      return;
    }

    // Hover motion (btn >= 32)
    if (btn >= 32) {
      const hovered = this.cardRects.find(
        (r) => col >= r.x && col < r.x + r.w && row >= r.y && row < r.y + r.h,
      );
      if (hovered && hovered.index !== this.selectedIdx) {
        this.selectedIdx = hovered.index;
        this.dirty = true;
      }
      return;
    }

    if (!isPress) return;

    // Click on top bar filter tabs (row === 1)
    if (row === 1) {
      for (const tab of this.filterTabs) {
        if (col >= tab.x0 && col <= tab.x1) {
          this.filter = tab.mode;
          this.page = 0;
          this.selectedIdx = 0;
          this.zoomScroll = 0;
          this.clampSelection();
          this.pumpHydration();
          this.dirty = true;
          return;
        }
      }
    }

    // Click on a session card
    const hitCard = this.cardRects.find(
      (r) => col >= r.x && col < r.x + r.w && row >= r.y && row < r.y + r.h,
    );
    if (hitCard) {
      this.selectedIdx = hitCard.index;
      const session = this.sessions.find((s) => s.sessionId === hitCard.sessionId);
      if (!session) return;

      if (btn === 0) {
        // Left click -> SHOOT!
        this.disarmOtherSessions(session.sessionId);
        void this.shootSession(session, hitCard);
      } else if (btn === 2) {
        // Right click -> toggle shield!
        session.shielded = !session.shielded;
        session.confirmArmed = false;
        this.setToast(
          session.shielded ? `🔒 Shielded ${session.label}` : `🔓 Unshielded ${session.label}`,
          NES.cyan,
          1800,
        );
      } else if (btn === 1) {
        // Middle click -> jump to session
        void this.jumpToSelected();
      }
      this.dirty = true;
      return;
    }

    // Left click on empty sky -> MISS! Laughing dog!
    if (btn === 0 && row >= 2 && row < this.height - 5) {
      this.sound.play("shot");
      this.zapperFlashUntilMs = Date.now() + 80;
      this.zapperTargetId = null;
      this.shells = this.shells <= 1 ? 3 : this.shells - 1;
      this.hitHistory.push("miss");
      if (this.hitHistory.length > 10) this.hitHistory.shift();
      this.floatingTexts.push({
        x: col - 2,
        y: row,
        text: "MISS!",
        color: NES.red,
        life: 0,
        maxLife: 0.9,
      });
      setTimeout(() => {
        if (this.running) this.triggerDog("laugh", "HEHEHE! Missed!", col - 8);
      }, 140);
      this.dirty = true;
    }
  }

  private handleKey(key: string): void {
    // Rename modal captures text input
    if (this.modal === "rename") {
      if (key === "escape") {
        this.modal = "none";
        this.renameSessionId = null;
      } else if (key === "enter") {
        void this.commitRename();
      } else if (key === "backspace") {
        this.renameValue = this.renameValue.slice(0, -1);
      } else if (key.length === 1 && key >= " " && key <= "~") {
        if (this.renameValue.length < 48) {
          this.renameValue += key;
        }
      }
      this.dirty = true;
      return;
    }

    // Credits Victory Lap modal
    if (this.modal === "credits") {
      if (key === "m") {
        this.sound.setMuted(!this.sound.muted);
        this.dirty = true;
      } else if (key === "escape" || key === "c" || key === "q" || key === "enter" || key === " ") {
        this.closeCredits();
      }
      return;
    }

    // Help modal
    if (this.modal === "help") {
      if (key === "c") {
        this.openCredits();
      } else if (key === "escape" || key === "?" || key === "q" || key === "enter" || key === " ") {
        this.modal = "none";
        this.dirty = true;
      }
      return;
    }

    // Main N-up & 1×1 Grid Keys
    const items = this.getPageSessions();
    const cols = this.grid;

    switch (key) {
      case "q":
      case "escape": {
        const armed = this.sessions.some((s) => s.confirmArmed);
        if (key === "escape" && armed) {
          this.disarmOtherSessions();
          return;
        }
        if (key === "escape" && this.grid === 1) {
          this.toggleZoom();
          return;
        }
        this.quit();
        return;
      }
      case "left":
        if (this.grid === 1) {
          this.changePage(-1);
          const sel = this.getSelectedSession();
          if (sel) this.refreshOne(sel);
        } else if (items.length > 0) {
          this.selectedIdx = (this.selectedIdx - 1 + items.length) % items.length;
          this.disarmOtherSessions(items[this.selectedIdx]?.sessionId);
        }
        break;
      case "right":
        if (this.grid === 1) {
          this.changePage(1);
          const sel = this.getSelectedSession();
          if (sel) this.refreshOne(sel);
        } else if (items.length > 0) {
          this.selectedIdx = (this.selectedIdx + 1) % items.length;
          this.disarmOtherSessions(items[this.selectedIdx]?.sessionId);
        }
        break;
      case "up":
        if (this.grid === 1) {
          this.scrollZoom(3);
        } else if (items.length > 0) {
          const next = this.selectedIdx - cols;
          this.selectedIdx = next >= 0 ? next : Math.max(0, items.length - 1);
          this.disarmOtherSessions(items[this.selectedIdx]?.sessionId);
        }
        break;
      case "down":
        if (this.grid === 1) {
          this.scrollZoom(-3);
        } else if (items.length > 0) {
          const next = this.selectedIdx + cols;
          this.selectedIdx = next < items.length ? next : this.selectedIdx % cols;
          this.disarmOtherSessions(items[this.selectedIdx]?.sessionId);
        }
        break;
      case " ":
      case "enter": {
        const sel = this.getSelectedSession();
        if (sel) {
          const rect = this.cardRects.find((r) => r.sessionId === sel.sessionId);
          this.disarmOtherSessions(sel.sessionId);
          void this.shootSession(sel, rect);
        }
        break;
      }
      case "j":
        void this.jumpToSelected();
        break;
      case "r":
        this.openRenameModal();
        break;
      case "s": {
        const sel = this.getSelectedSession();
        if (sel) {
          sel.shielded = !sel.shielded;
          sel.confirmArmed = false;
          this.setToast(
            sel.shielded ? `🔒 Shielded ${sel.label}` : `🔓 Unshielded ${sel.label}`,
            NES.cyan,
            1800,
          );
        }
        break;
      }
      case "k":
      case "z":
      case "i":
        this.toggleZoom();
        break;
      case "g": {
        const nextGrid: GridDensity =
          this.grid === 1 ? 2 : this.grid === 2 ? 3 : this.grid === 3 ? 4 : 1;
        this.switchGrid(nextGrid);
        this.setToast(`Grid layout: ${this.grid}×${this.grid} (${this.perPage()}-up)`, NES.yellow, 1600);
        break;
      }
      case "f":
      case "tab": {
        const idx = FILTER_ORDER.indexOf(this.filter);
        this.filter = FILTER_ORDER[(idx + 1) % FILTER_ORDER.length]!;
        this.page = 0;
        this.selectedIdx = 0;
        this.clampSelection();
        this.pumpHydration();
        break;
      }
      case "1":
      case "2":
      case "3":
      case "4":
      case "5": {
        const mode = FILTER_ORDER[Number(key) - 1];
        if (mode) {
          this.filter = mode;
          this.page = 0;
          this.selectedIdx = 0;
          this.zoomScroll = 0;
          this.clampSelection();
          this.pumpHydration();
        }
        break;
      }
      case "d": {
        this.dryRun = !this.dryRun;
        this.setToast(
          this.dryRun
            ? "○ DRY-RUN ON — Shooting simulates kills without touching Rex"
            : "● LIVE FIRE ON — Shooting runs real `rex kill`!",
          this.dryRun ? NES.cyan : NES.red,
          2800,
        );
        break;
      }
      case "m": {
        this.sound.setMuted(!this.sound.muted);
        this.setToast(this.sound.muted ? "♪ Sound MUTED" : "♪ 8-bit SFX ON", NES.yellow, 1500);
        if (!this.sound.muted) this.sound.play("quack");
        break;
      }
      case "c":
        this.openCredits();
        return;
      case "[":
        this.changePage(-1);
        if (this.grid === 1) {
          const sel = this.getSelectedSession();
          if (sel) this.refreshOne(sel);
        }
        break;
      case "]":
        this.changePage(1);
        if (this.grid === 1) {
          const sel = this.getSelectedSession();
          if (sel) this.refreshOne(sel);
        }
        break;
      case "pageup":
        if (this.grid === 1) {
          this.scrollZoom(12);
        } else {
          this.changePage(-1);
        }
        break;
      case "pagedown":
        if (this.grid === 1) {
          this.scrollZoom(-12);
        } else {
          this.changePage(1);
        }
        break;
      case "R":
        this.setToast("Refreshing Rex sessions...", NES.cyan, 1500);
        void this.refreshSessions();
        break;
      case "?":
        this.modal = "help";
        break;
    }

    this.dirty = true;
  }

  private changePage(delta: number): void {
    const pages = this.totalPages();
    this.page = (this.page + delta + pages) % pages;
    this.selectedIdx = 0;
    this.zoomScroll = 0;
    this.clampSelection();
    this.pumpHydration();
    this.dirty = true;
  }

  private switchGrid(nextGrid: GridDensity): void {
    const globalIdx = this.page * this.perPage() + this.selectedIdx;
    if (this.grid !== 1) {
      this.prevMultiGrid = this.grid;
    }
    if (nextGrid !== 1) {
      this.prevMultiGrid = nextGrid;
    }
    this.grid = nextGrid;
    this.page = Math.floor(globalIdx / this.perPage());
    this.selectedIdx = globalIdx % this.perPage();
    this.zoomScroll = 0;
    this.clampSelection();
    this.pumpHydration();
    if (this.grid === 1) {
      const sel = this.getSelectedSession();
      if (sel) this.refreshOne(sel);
    }
    this.dirty = true;
  }

  private toggleZoom(): void {
    if (this.grid === 1) {
      this.switchGrid(this.prevMultiGrid);
    } else if (this.getSelectedSession()) {
      this.switchGrid(1);
    }
  }

  private scrollZoom(deltaLines: number): void {
    const sel = this.getSelectedSession();
    if (!sel) return;
    const totalLines = (sel.rawCapture || "").split("\n").length;
    const viewRows = Math.max(4, this.height - 13);
    const maxScroll = Math.max(0, totalLines - viewRows);
    this.zoomScroll = Math.max(0, Math.min(maxScroll, this.zoomScroll + deltaLines));
    this.dirty = true;
  }

  private openCredits(): void {
    this.modal = "credits";
    this.creditsElapsedMs = 0;
    this.sound.startMusic("victory");
    this.dirty = true;
  }

  private closeCredits(): void {
    this.modal = "none";
    this.sound.stopMusic();
    this.dirty = true;
  }

  private refreshOne(session: SessionInfo): void {
    void this.backend.hydrateSession(session).then((fresh) => {
      const idx = this.sessions.findIndex((x) => x.sessionId === session.sessionId);
      if (idx !== -1 && !this.sessions[idx]!.killed) {
        const prev = this.sessions[idx]!;
        this.sessions[idx] = {
          ...fresh,
          shielded: prev.shielded,
          confirmArmed: prev.confirmArmed,
          dying: prev.dying,
          killed: prev.killed,
        };
        this.dirty = true;
      }
    });
  }

  // ============================================================================
  // Animation Tick & Rendering
  // ============================================================================

  private tick(): void {
    const now = Date.now();
    const dtMs = Math.min(100, now - this.lastTickMs);
    const dt = dtMs / 1000;
    this.lastTickMs = now;
    this.frameCounter++;

    let animating = false;

    // Credits Victory Lap animation clock
    if (this.modal === "credits") {
      this.creditsElapsedMs += dtMs;
      animating = true;
    }

    // Zapper flash
    if (now <= this.zapperFlashUntilMs + 40) {
      animating = true;
    }

    // Toast expiry
    if (this.toastMsg && now > this.toastUntilMs) {
      this.toastMsg = "";
      animating = true;
    }

    // Ambient flying duck across the header/top
    if (this.ambientDuck) {
      this.ambientDuck.x += this.ambientDuck.vx * dt;
      this.ambientDuck.wingPhase += dt * 11;
      animating = true;
      if (this.ambientDuck.x < -20 || this.ambientDuck.x > this.width + 16) {
        this.ambientDuck = null;
      }
    }

    // Falling ducks
    const grassTop = this.height - 6;
    for (let i = this.fallingDucks.length - 1; i >= 0; i--) {
      const d = this.fallingDucks[i]!;
      d.elapsedMs += dtMs;
      animating = true;

      if (d.phase === "hit" && d.elapsedMs >= 320) {
        d.phase = "fall";
        if (!d.playedFallSfx) {
          d.playedFallSfx = true;
          this.sound.play("hit");
        }
      }

      if (d.phase === "fall") {
        d.y += 28 * dt;
        d.x += Math.sin(d.elapsedMs * 0.025) * 0.6;
        if (d.y >= grassTop - 1) {
          // Duck hit the grass! Mark session killed and pop up the triumphant dog!
          const sess = this.sessions.find((s) => s.sessionId === d.sessionId);
          if (sess) {
            sess.killed = true;
            sess.dying = false;
          }
          this.zoomScroll = 0;
          this.clampSelection();
          this.pumpHydration();
          this.fallingDucks.splice(i, 1);
          const prefix = this.dryRun ? "[DRY] " : "";
          this.triggerDog("hold", `${prefix}BAGGED ${d.label}! +${d.points}`, d.x - 2);
        }
      }
    }

    // Feather particles
    for (let i = this.feathers.length - 1; i >= 0; i--) {
      const f = this.feathers[i]!;
      f.life += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 16 * dt;
      f.vx *= 0.96;
      animating = true;
      if (f.life >= f.maxLife) {
        this.feathers.splice(i, 1);
      }
    }

    // Floating score texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i]!;
      ft.life += dt;
      ft.y -= 5 * dt;
      animating = true;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // Dog animation
    if (this.dog) {
      this.dog.elapsedMs += dtMs;
      animating = true;
      if (this.dog.elapsedMs >= this.dog.durationMs) {
        this.dog = null;
      }
    } else if (
      this.modal === "none" &&
      this.fallingDucks.length === 0 &&
      now >= this.nextIdleTauntAtMs &&
      this.sessions.some((s) => !s.killed)
    ) {
      // Occasional idle laughing dog popping up behind the grass (no ducks in hand!)
      const maxX = Math.max(4, this.width - SPRITE_DOG_LAUGH_1.width - 4);
      const randX = 4 + Math.floor(Math.random() * maxX);
      this.triggerDog("laugh", this.pickIdleTaunt(), randX);
      animating = true;
    }

    // Subtle wing flap on selected stale card every ~12 frames
    if (this.frameCounter % 12 === 0) {
      animating = true;
    }

    if (this.dirty || animating) {
      this.dirty = false;
      this.renderFrame(now);
    }
  }

  public buildFrameBuffer(now = Date.now()): TerminalBuffer {
    const w = this.width;
    const h = this.height;
    const isFlash = now < this.zapperFlashUntilMs;

    const buf = new TerminalBuffer(w, h, isFlash ? NES.black : NES.skyBg);

    this.drawHeader(buf, isFlash);

    if (this.modal === "credits") {
      this.drawCreditsModal(buf);
      // Occasional laughing dog peeking behind the grass during the Victory Lap!
      const cycleMs = 7500;
      const showMs = 2100;
      const offsetMs = (this.creditsElapsedMs + 4500) % cycleMs;
      if (offsetMs < showMs) {
        const peekIndex = Math.floor((this.creditsElapsedMs + 4500) / cycleMs);
        const captions = ["HEHEHE!", "4AM CLUB!", "QUACK QUACK!"];
        const sideRight = peekIndex % 2 === 0;
        const dogX = sideRight
          ? Math.max(4, w - SPRITE_DOG_LAUGH_1.width - 8)
          : 6;
        this.drawDogBehindGrass(buf, {
          mode: "laugh",
          caption: captions[peekIndex % captions.length]!,
          x: dogX,
          elapsedMs: offsetMs,
          durationMs: showMs,
        });
      }
      this.drawGrassAndHud(buf);
      return buf;
    }

    this.drawGrid(buf, isFlash, now);

    // Draw ambient flying duck
    if (this.ambientDuck && !isFlash) {
      const frames = [SPRITE_DUCK_FLY_UP, SPRITE_DUCK_FLY_MID, SPRITE_DUCK_FLY_DOWN, SPRITE_DUCK_FLY_MID];
      const sprite = frames[Math.floor(this.ambientDuck.wingPhase) % frames.length]!;
      buf.drawSprite(
        this.ambientDuck.x,
        this.ambientDuck.y,
        sprite,
        DUCK_PALETTES[this.ambientDuck.variant],
        this.ambientDuck.vx < 0,
      );
    }

    // Draw falling ducks
    for (const d of this.fallingDucks) {
      const sprite =
        d.phase === "hit"
          ? SPRITE_DUCK_HIT
          : Math.floor(d.elapsedMs / 90) % 2 === 0
            ? SPRITE_DUCK_FALL_1
            : SPRITE_DUCK_FALL_2;
      buf.drawSprite(d.x, d.y, sprite, DUCK_PALETTES[d.variant]);
    }

    // Draw feather particles
    for (const f of this.feathers) {
      buf.setCell(f.x, f.y, f.ch, f.color, buf.getBg(Math.floor(f.x), Math.floor(f.y)), true);
    }

    // Draw floating score/status texts
    for (const ft of this.floatingTexts) {
      buf.drawText(ft.x, ft.y, ft.text, ft.color, undefined, { bold: true });
    }

    // Draw Dog rising behind the grass!
    if (this.dog) {
      this.drawDogBehindGrass(buf, this.dog);
    }

    // Draw bottom NES Grass + Classic Arcade HUD (drawn AFTER dog so grass masks dog's lower body!)
    this.drawGrassAndHud(buf);

    // Draw active modal on top
    if (this.modal === "help") {
      this.drawHelpModal(buf);
    } else if (this.modal === "rename") {
      this.drawRenameModal(buf);
    }

    return buf;
  }

  private renderFrame(now: number): void {
    const buf = this.buildFrameBuffer(now);
    process.stdout.write(buf.render());
  }

  private drawHeader(buf: TerminalBuffer, isFlash: boolean): void {
    const w = buf.width;
    const bg = isFlash ? NES.black : NES.skyHeader;
    buf.fillRect(0, 0, w, 2, bg);

    // Row 0: Brand + Fire Mode + Right Controls
    buf.drawText(1, 0, "🦆 STUCK HUNT", NES.yellow, bg, { bold: true });
    let x = 16;

    if (this.backend.isDemo) {
      buf.drawText(x, 0, " DEMO (FAKE SESSIONS) ", NES.black, NES.orange, { bold: true });
      x += 23;
    } else if (this.dryRun) {
      buf.drawText(x, 0, " ○ DRY-RUN ", NES.black, NES.cyan, { bold: true });
      x += 12;
    } else {
      buf.drawText(x, 0, " ● LIVE FIRE ", NES.white, NES.red, { bold: true });
      x += 14;
    }

    const hydratedCount = this.sessions.filter((s) => s.hydrated && !s.killed).length;
    const totalAlive = this.sessions.filter((s) => !s.killed).length;
    if (hydratedCount < totalAlive) {
      buf.drawText(x + 1, 0, `Scanning ${hydratedCount}/${totalAlive}…`, NES.muted, bg);
    } else if (this.toastMsg) {
      buf.drawText(x + 1, 0, truncateText(this.toastMsg, Math.max(10, w - x - 34)), this.toastColor, bg, {
        bold: true,
      });
    }

    // Right side of Row 0: Grid + Page + SFX
    const pageStr = `Pg ${this.page + 1}/${this.totalPages()}`;
    const gridStr = `[${this.grid}×${this.grid}]`;
    const sfxStr = this.sound.muted ? "♪ OFF" : "♪ ON";
    const rightText = `${gridStr}  ${pageStr}  ${sfxStr}`;
    buf.drawText(Math.max(1, w - rightText.length - 1), 0, rightText, NES.white, bg, { bold: true });

    // Row 1: Filter Tabs with counts
    this.filterTabs = [];
    let tx = 1;
    for (let i = 0; i < FILTER_ORDER.length; i++) {
      const mode = FILTER_ORDER[i]!;
      const count = this.getFilteredSessions(mode).length;
      const active = mode === this.filter;
      const label = ` ${i + 1}:${FILTER_LABELS[mode]} (${count}) `;
      const tabFg = active ? NES.black : NES.termText;
      const tabBg = active ? NES.yellow : [32, 46, 74] as RGB;
      buf.drawText(tx, 1, label, tabFg, tabBg, { bold: active });
      this.filterTabs.push({ mode, x0: tx, x1: tx + label.length - 1 });
      tx += label.length + 1;
    }

    const hint = "Click/Space:Shoot  ?:Help";
    if (w - tx > hint.length + 2) {
      buf.drawText(w - hint.length - 1, 1, hint, NES.muted, bg);
    }
  }

  private drawGrid(buf: TerminalBuffer, isFlash: boolean, now: number): void {
    const gridTop = 2;
    const gridBottom = this.height - 6; // reserve 6 lines for grass + HUD
    const availH = Math.max(4, gridBottom - gridTop);
    const availW = this.width;

    const cols = this.grid;
    const rows = this.grid;
    const gapX = cols >= 4 ? 1 : 1;
    const gapY = rows >= 4 ? 0 : 1;

    const cardW = Math.max(16, Math.floor((availW - gapX * (cols + 1)) / cols));
    const cardH = Math.max(5, Math.floor((availH - gapY * (rows - 1)) / rows));

    const items = this.getPageSessions();
    this.cardRects = [];

    if (items.length === 0) {
      const msg =
        this.sessions.length === 0
          ? "No Rex sessions found! Press [R] to refresh."
          : `All clear in "${FILTER_LABELS[this.filter]}"! Press [f] to switch filter.`;
      const mx = Math.max(2, Math.floor((availW - msg.length) / 2));
      const my = gridTop + Math.floor(availH / 2);
      buf.drawText(mx, my, msg, NES.yellow, undefined, { bold: true });
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const session = items[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      if (row >= rows) break;

      const x = gapX + col * (cardW + gapX);
      const y = gridTop + row * (cardH + gapY);

      this.cardRects.push({
        sessionId: session.sessionId,
        x,
        y,
        w: cardW,
        h: cardH,
        index: i,
      });

      this.drawSessionCard(buf, session, x, y, cardW, cardH, i === this.selectedIdx, isFlash, now);
    }
  }

  private drawSessionCard(
    buf: TerminalBuffer,
    s: SessionInfo,
    x: number,
    y: number,
    w: number,
    h: number,
    selected: boolean,
    isFlash: boolean,
    _now: number,
  ): void {
    const isZapperTarget = isFlash && this.zapperTargetId === s.sessionId;

    // Classic NES Zapper hit-detection flash: target turns pure white, rest turns black!
    if (isZapperTarget) {
      buf.fillRect(x, y, w, h, NES.cardBgFlash);
      buf.drawText(
        x + Math.max(1, Math.floor((w - 6) / 2)),
        y + Math.floor(h / 2),
        "BANG!!",
        NES.black,
        NES.cardBgFlash,
        { bold: true },
      );
      return;
    }

    if (isFlash) {
      buf.fillRect(x, y, w, h, NES.black);
      return;
    }

    if (s.dying) {
      buf.drawBox(x, y, w, h, NES.dimText, NES.cardBgShot, "single");
      buf.drawText(
        x + Math.max(2, Math.floor((w - 10) / 2)),
        y + Math.floor(h / 2),
        "💥 BAGGED!",
        NES.yellow,
        NES.cardBgShot,
        { bold: true },
      );
      return;
    }

    // Determine card colors & border
    let borderFg: RGB = NES.borderNormal;
    let cardBg: RGB = selected ? NES.cardBgHover : NES.cardBg;

    if (s.confirmArmed) {
      borderFg = NES.red;
      cardBg = [48, 20, 24];
    } else if (selected) {
      borderFg = NES.borderSelected;
    } else if (s.shielded) {
      borderFg = NES.borderShield;
      cardBg = NES.cardBgShield;
    } else if (s.status === "exited") {
      borderFg = NES.borderExited;
    } else if (s.status === "stale") {
      borderFg = NES.borderStale;
      cardBg = NES.cardBgStale;
    } else if (s.status === "active") {
      borderFg = NES.borderActive;
      cardBg = NES.cardBgActive;
    }

    buf.drawBox(x, y, w, h, borderFg, cardBg, selected ? "heavy" : "rounded");

    // Crosshair reticle ticks on the selected card!
    if (selected) {
      const mx = x + Math.floor(w / 2);
      const my = y + Math.floor(h / 2);
      buf.setCell(mx, y, "╋", NES.red, cardBg, true);
      buf.setCell(mx, y + h - 1, "╋", NES.red, cardBg, true);
      buf.setCell(x, my, "╋", NES.red, cardBg, true);
      buf.setCell(x + w - 1, my, "╋", NES.red, cardBg, true);
    }

    const innerW = w - 2;
    const innerX = x + 1;

    // Header row inside card (y + 1): Icon + Session Label + Age + Points
    let statusBadge = "●";
    let statusColor: RGB = NES.muted;
    if (s.shielded) {
      statusBadge = "🔒";
      statusColor = NES.cyan;
    } else if (s.status === "exited") {
      statusBadge = "💀";
      statusColor = NES.red;
    } else if (s.status === "stale") {
      statusBadge = "🦆";
      statusColor = NES.orange;
    } else if (s.status === "idle") {
      statusBadge = "💤";
      statusColor = NES.yellow;
    } else if (s.status === "active") {
      statusBadge = "⚡";
      statusColor = NES.green;
    }

    const rightMeta = `${s.ageLabel} +${s.points}`;
    const maxTitleW = Math.max(6, innerW - rightMeta.length - 4);
    const titleStr = truncateText(s.label, maxTitleW);

    buf.drawText(innerX, y + 1, statusBadge, statusColor, cardBg);
    buf.drawText(innerX + 3, y + 1, titleStr, selected ? NES.yellow : NES.white, cardBg, {
      bold: true,
    });
    buf.drawText(
      x + w - rightMeta.length - 1,
      y + 1,
      rightMeta,
      s.status === "exited" || s.status === "stale" ? NES.orange : NES.muted,
      cardBg,
    );

    const isZoomed = this.grid === 1;

    // Subheader row (y + 2): foreground process, cwd, status pill
    if (h >= 5) {
      let metaLeft = "";
      let metaColor: RGB = NES.muted;
      if (s.confirmArmed) {
        metaLeft = `⚠ ACTIVE (${s.foregroundName ?? "proc"}) — SHOOT AGAIN!`;
        metaColor = NES.red;
      } else if (!s.hydrated) {
        metaLeft = "Inspecting session…";
        metaColor = NES.dimText;
      } else if (s.lastExit !== null) {
        const cwdText = isZoomed ? (s.foregroundCwd ?? "") : shortenPath(s.foregroundCwd);
        metaLeft = `EXIT ${s.lastExit} · ${cwdText}`;
        metaColor = NES.red;
      } else {
        const proc = s.foregroundName || "shell";
        const cwd = isZoomed ? (s.foregroundCwd ?? "") : shortenPath(s.foregroundCwd);
        const tag = s.isAutoNamed ? " [auto]" : "";
        const panes = s.blockCount > 1 || isZoomed ? ` ${s.windowCount}w/${s.blockCount}p` : "";
        const reasons =
          isZoomed && s.staleReasons.length > 0 ? ` · ${s.staleReasons.join(", ")}` : "";
        metaLeft = `${proc} ${cwd}${tag}${panes}${reasons}`;
        metaColor = s.status === "active" ? NES.green : NES.cyan;
      }
      buf.drawText(innerX, y + 2, truncateText(metaLeft, innerW), metaColor, cardBg, {
        bold: s.confirmArmed,
      });
    }

    // Terminal capture preview area (y + 3 .. y + h - 2)
    const previewTop = y + 3;
    const previewRows = h - 4;
    if (previewRows > 0) {
      // Subtle divider line if tall enough
      let startRow = previewTop;
      let maxLines = previewRows;
      if (previewRows >= 4) {
        for (let cx = innerX; cx < x + w - 1; cx++) {
          buf.setCell(cx, previewTop, "─", [38, 49, 72], cardBg);
        }
        startRow = previewTop + 1;
        maxLines = previewRows - 1;
      }

      if (!s.hydrated) {
        buf.drawText(innerX, startRow, "…loading terminal capture", NES.dimText, cardBg, {
          dim: true,
        });
      } else {
        const sourceLines = isZoomed
          ? (s.rawCapture ? s.rawCapture.split("\n") : s.captureLines)
          : s.captureLines;
        while (sourceLines.length > 0 && sourceLines[sourceLines.length - 1]!.trim() === "") {
          sourceLines.pop();
        }

        if (sourceLines.length === 0) {
          buf.drawText(innerX, startRow, "(empty terminal)", NES.dimText, cardBg, { dim: true });
        } else {
          let visibleLines: string[];
          if (isZoomed) {
            const maxScroll = Math.max(0, sourceLines.length - maxLines);
            const clampedScroll = Math.min(this.zoomScroll, maxScroll);
            const start = Math.max(0, maxScroll - clampedScroll);
            visibleLines = sourceLines.slice(start, start + maxLines);
            if (maxScroll > 0 && previewRows >= 4) {
              const scrollBadge =
                clampedScroll > 0
                  ? ` ↑ ${clampedScroll}/${maxScroll} lines `
                  : ` ${sourceLines.length} lines (↑/↓ scroll) `;
              buf.drawText(
                Math.max(innerX, x + w - scrollBadge.length - 2),
                previewTop,
                scrollBadge,
                NES.cyan,
                cardBg,
              );
            }
          } else {
            visibleLines = sourceLines.slice(-maxLines);
          }

          for (let li = 0; li < visibleLines.length; li++) {
            const line = visibleLines[li]!.replace(/\t/g, "  ");
            buf.drawText(
              innerX,
              startRow + li,
              truncateText(line, innerW),
              NES.termText,
              cardBg,
              { dim: !selected && s.status !== "active" },
            );
          }
        }
      }
    }

    // Selected card gets a cute animated mini flying duck perched on the bottom-right corner if stale/idle!
    if (
      selected &&
      !s.shielded &&
      (s.status === "stale" || s.status === "exited" || s.status === "idle") &&
      w >= 26 &&
      h >= 8
    ) {
      const sprite =
        Math.floor(this.frameCounter / 10) % 2 === 0
          ? SPRITE_MINI_DUCK_UP
          : SPRITE_MINI_DUCK_DOWN;
      buf.drawSprite(x + w - 14, y + h - 5, sprite, DUCK_PALETTES[s.duckVariant]);
    }

    // Bottom border badge for current session or quick action hint on selected
    if (s.isCurrent && w >= 18) {
      const badge = isZoomed
        ? " ★ THIS SESSION  [k] Unzoom  [←/→] Prev/Next "
        : " ★ THIS SESSION ";
      buf.drawText(x + 2, y + h - 1, truncateText(badge, w - 4), NES.black, NES.cyan, {
        bold: true,
      });
    } else if (selected && w >= 24) {
      const hint = isZoomed
        ? s.shielded
          ? " [s] Unshield  [j] Jump  [k] Unzoom  [←/→] Prev/Next "
          : " [Space] SHOOT  [j] Jump  [k] Unzoom  [←/→] Prev/Next "
        : s.shielded
          ? " [s] Unshield  [j] Jump  [k] Zoom "
          : " [Space] SHOOT  [j] Jump  [k] Zoom ";
      buf.drawText(x + 2, y + h - 1, truncateText(hint, w - 4), NES.black, NES.yellow, {
        bold: true,
      });
    }
  }

  private drawDogBehindGrass(buf: TerminalBuffer, dog: DogAnim): void {
    const grassTop = this.height - 6;
    const progress = dog.elapsedMs / dog.durationMs;

    // Pop up smoothly (0..0.18), hold (0.18..0.82), duck back down (0.82..1.0)
    let lift = 1;
    if (progress < 0.18) {
      lift = progress / 0.18;
    } else if (progress > 0.82) {
      lift = (1 - progress) / 0.18;
    }
    lift = Math.max(0, Math.min(1, lift));

    const sprite =
      dog.mode === "hold"
        ? SPRITE_DOG_HOLD
        : Math.floor(dog.elapsedMs / 130) % 2 === 0
          ? SPRITE_DOG_LAUGH_1
          : SPRITE_DOG_LAUGH_2;

    const spriteCellsH = Math.ceil(sprite.height / 2);
    const drawY = Math.round(grassTop - spriteCellsH * lift + 1);

    buf.drawSprite(dog.x, drawY, sprite, DOG_PALETTE);

    // Speech bubble above the dog!
    if (lift > 0.5 && dog.caption) {
      const bubble = ` ${dog.caption} `;
      const bx = Math.max(1, Math.min(this.width - bubble.length - 1, dog.x - 2));
      const by = Math.max(2, drawY - 1);
      buf.drawText(
        bx,
        by,
        bubble,
        NES.black,
        dog.mode === "hold" ? NES.yellow : NES.orange,
        { bold: true },
      );
    }
  }

  private drawGrassAndHud(buf: TerminalBuffer): void {
    const w = buf.width;
    const h = buf.height;

    // 3 rows of lush NES grass strip (h - 6 .. h - 4)
    const grassY = h - 6;
    buf.fillRect(0, grassY, w, 3, NES.grassDark);
    for (let x = 0; x < w; x += SPRITE_GRASS_TILE.width) {
      buf.drawSprite(x, grassY, SPRITE_GRASS_TILE, GRASS_PALETTE);
    }
    // Decorative bushes on left & right edges
    if (w >= 44) {
      buf.drawSprite(2, grassY - 1, SPRITE_BUSH, GRASS_PALETTE);
      buf.drawSprite(w - 14, grassY - 1, SPRITE_BUSH, GRASS_PALETTE);
    }

    // 3 rows of classic NES black arcade HUD!
    const hudY = h - 3;
    buf.fillRect(0, hudY, w, 3, NES.hudBg);

    // Top border of HUD in NES dirt brown
    for (let x = 0; x < w; x++) {
      buf.setCell(x, hudY, "▀", NES.dirtLight, NES.hudBg);
    }

    // HUD Row 1: SHOT | HIT ducks | BAGGED | SCORE
    const row1 = hudY + 1;

    // SHOT counter (3 orange shotgun shells)
    const shellsStr = "▮".repeat(this.shells) + "▯".repeat(3 - this.shells);
    buf.drawText(2, row1, "SHOT ", NES.cyan, NES.hudBg, { bold: true });
    buf.drawText(7, row1, shellsStr, NES.orange, NES.hudBg, { bold: true });

    // HIT bar (10 classic NES duck pips!)
    const hitX = 13;
    buf.drawText(hitX, row1, "HIT ", NES.green, NES.hudBg, { bold: true });
    for (let i = 0; i < 10; i++) {
      const entry = this.hitHistory[i];
      const ch = entry === "hit" ? "🦆" : entry === "miss" ? "✕ " : "· ";
      const fg = entry === "hit" ? NES.white : entry === "miss" ? NES.red : NES.dimText;
      buf.drawText(hitX + 4 + i * 2, row1, ch, fg, NES.hudBg);
    }

    // Bagged count
    const bagText = `BAGGED: ${this.killedCount}`;
    const bagX = hitX + 27;
    if (bagX + bagText.length + 18 < w) {
      buf.drawText(bagX, row1, bagText, NES.yellow, NES.hudBg, { bold: true });
    }

    // Right-aligned 6-digit NES SCORE
    const scoreStr = `SCORE ${String(this.score).padStart(6, "0")}`;
    buf.drawText(Math.max(2, w - scoreStr.length - 2), row1, scoreStr, NES.white, NES.hudBg, {
      bold: true,
    });

    // HUD Row 2: Compact keybind bar
    const row2 = hudY + 2;
    const keys =
      "[Space/Click] Shoot  [←↑↓→] Aim  [j] Jump  [k] Zoom  [r] Rename  [s] Shield  [g] Grid  [f] Filter  [d] Dry-Run  [m] SFX  [R] Refresh  [q] Quit";
    buf.drawText(2, row2, truncateText(keys, w - 4), NES.muted, NES.hudBg);
  }

  private drawRenameModal(buf: TerminalBuffer): void {
    const mw = Math.min(58, buf.width - 6);
    const mh = 7;
    const mx = Math.floor((buf.width - mw) / 2);
    const my = Math.floor((buf.height - mh) / 2);

    buf.drawBox(mx, my, mw, mh, NES.yellow, [18, 24, 38], "double");
    buf.drawText(mx + 2, my + 1, "✏ Rename Rex Session", NES.yellow, [18, 24, 38], { bold: true });
    buf.fillRect(mx + 2, my + 3, mw - 4, 1, [10, 14, 24]);
    buf.drawText(
      mx + 3,
      my + 3,
      truncateText(this.renameValue, mw - 7) + "▌",
      NES.white,
      [10, 14, 24],
      { bold: true },
    );
    buf.drawText(mx + 2, my + 5, "[Enter] Save   [Esc] Cancel", NES.muted, [18, 24, 38]);
  }

  private drawHelpModal(buf: TerminalBuffer): void {
    const lines = [
      "🦆 STUCK HUNT — Rex Session Cleanup Game",
      "",
      "  Space / Enter / Click   Shoot & kill selected session",
      "  Arrows / Mouse          Aim crosshair across N-up grid",
      "  j / Middle-Click        Jump to session in Rex.app",
      "  k                       Toggle [1×1] Zoom view (←/→ prev/next, ↑/↓ scroll)",
      "  r                       Rename session inline",
      "  s / Right-Click         Toggle Shield (protects session)",
      "  g                       Cycle grid density (1×1 / 2×2 / 3×3 / 4×4)",
      "  f / Tab / 1-5           Filter (All / Stale / Auto / Idle / Active)",
      "  [ / ] / PgUp / PgDn     Previous / Next page",
      "  d                       Toggle Dry-Run vs Live Fire",
      "  m                       Mute / Unmute 8-bit Zapper SFX",
      "  R                       Refresh sessions from Rex",
      "  c                       Credits",
      "  q / Esc                 Quit Stuck Hunt",
      "",
      "  Safety: Current session is auto-shielded. Active processes",
      "  require a double-tap shot to confirm!",
      "",
      "              Press any key or click to close",
    ];

    const mw = Math.min(72, buf.width - 4);
    const mh = Math.min(lines.length + 2, buf.height - 4);
    const mx = Math.floor((buf.width - mw) / 2);
    const my = Math.floor((buf.height - mh) / 2);

    buf.drawBox(mx, my, mw, mh, NES.yellow, [16, 22, 36], "double");
    for (let i = 0; i < lines.length && i + 1 < mh - 1; i++) {
      buf.drawText(
        mx + 2,
        my + 1 + i,
        truncateText(lines[i]!, mw - 4),
        i === 0 ? NES.yellow : i === lines.length - 1 ? NES.cyan : NES.termText,
        [16, 22, 36],
        { bold: i === 0 },
      );
    }
  }

  private drawCreditsModal(buf: TerminalBuffer): void {
    const w = buf.width;
    const h = buf.height;
    const t = this.creditsElapsedMs / 1000;
    const grassTop = h - 6;
    const top = 2;
    const panelH = Math.max(12, grassTop - top);
    const bg: RGB = [11, 14, 28];

    // Midnight neon sky backdrop above the grass
    buf.fillRect(0, top, w, panelH, bg);

    // Subtle twinkling neon starfield
    const starColors: RGB[] = [
      [88, 216, 252],  // neon cyan
      [244, 158, 194], // neon pink
      [252, 236, 72],  // electric yellow
      [164, 72, 188],  // neon violet
      [252, 252, 252], // crisp white
    ];
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 73 + 17) % Math.max(1, w - 4)) + 2;
      const sy = top + 1 + ((i * 31 + 5) % Math.max(1, panelH - 2));
      const phase = Math.sin(t * 3.2 + i * 1.7);
      if (phase > -0.25) {
        const ch = phase > 0.65 ? "✦" : phase > 0.2 ? "·" : ".";
        buf.setCell(sx, sy, ch, starColors[i % starColors.length]!, bg, phase > 0.65);
      }
    }

    // Victory lap ducks cruising across the top sky!
    const duckWing = Math.floor(t * 7) % 2 === 0 ? SPRITE_MINI_DUCK_UP : SPRITE_MINI_DUCK_DOWN;
    const d1x = Math.floor(((t * 18) % (w + 24)) - 12);
    const d2x = Math.floor(w + 12 - ((t * 14 + 35) % (w + 24)));
    buf.drawSprite(d1x, top + 1, duckWing, DUCK_PALETTES.green, false);
    if (panelH >= 16) {
      buf.drawSprite(d2x, top + 2, duckWing, DUCK_PALETTES.blue, true);
    }

    // Neon double-border frame around the credits stage
    const rainbow: RGB[] = [
      [244, 158, 194],
      [252, 148, 56],
      [252, 236, 72],
      [104, 212, 68],
      [48, 196, 244],
      [164, 72, 188],
    ];
    const borderCol = rainbow[Math.floor(t * 3) % rainbow.length]!;
    const boxW = Math.min(w - 4, 96);
    const boxH = Math.min(panelH - 1, 21);
    const bx = Math.floor((w - boxW) / 2);
    const by = top + Math.max(0, Math.floor((panelH - boxH) / 2));

    buf.drawBox(bx, by, boxW, boxH, borderCol, [14, 18, 34], "double");

    // Left: Dan's Fierce Rainbow Unicorn (34x17 cells)!
    const showUnicorn = boxW >= 68 && boxH >= 19;
    const unicornX = bx + 3;
    const unicornY = by + Math.max(1, Math.floor((boxH - Math.ceil(SPRITE_UNICORN.height / 2)) / 2));
    if (showUnicorn) {
      buf.drawSprite(unicornX, unicornY, SPRITE_UNICORN, UNICORN_PALETTE);
    }

    // Right (or centered on narrow terminals): Victory Lap Credits text!
    const textX = showUnicorn ? unicornX + SPRITE_UNICORN.width + 4 : bx + 4;
    const textW = Math.max(20, bx + boxW - textX - 3);
    const cy = by + Math.max(2, Math.floor((boxH - 13) / 2));

    const drawCentered = (row: number, text: string, fg: RGB, bold = false) => {
      if (row <= by || row >= by + boxH - 1) return;
      const clipped = truncateText(text, textW);
      const tx = textX + Math.max(0, Math.floor((textW - clipped.length) / 2));
      buf.drawText(tx, row, clipped, fg, [14, 18, 34], { bold });
    };

    const neonPulse = rainbow[Math.floor(t * 5) % rainbow.length]!;
    const neonAlt = rainbow[(Math.floor(t * 5) + 3) % rainbow.length]!;

    drawCentered(cy, "🦆  S T U C K   H U N T  🦆", NES.yellow, true);
    drawCentered(cy + 1, "★   V I C T O R Y   L A P   ★", neonPulse, true);

    // Subtle divider
    if (cy + 3 < by + boxH - 1) {
      const divW = Math.min(textW - 4, 34);
      const dx = textX + Math.floor((textW - divW) / 2);
      for (let i = 0; i < divW; i++) {
        buf.setCell(dx + i, cy + 3, "─", rainbow[(i + Math.floor(t * 8)) % rainbow.length]!, [14, 18, 34]);
      }
    }

    drawCentered(cy + 5, "Up all night with Neon", neonAlt, true);
    drawCentered(cy + 7, "By Dan Shaw  @dshaw", NES.white, true);
    drawCentered(cy + 8, "Founder of windstream.ai", [252, 196, 44], true);

    // Animated 8-bit chiptune equalizer bars!
    const eqGlyphs = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];
    let eq = "";
    for (let i = 0; i < 15; i++) {
      if (this.sound.muted) {
        eq += "▁";
      } else {
        const level = Math.abs(Math.sin(t * 9 + i * 0.75) * Math.cos(t * 4.5 - i * 0.4));
        eq += eqGlyphs[Math.min(eqGlyphs.length - 1, Math.floor(level * eqGlyphs.length))]!;
      }
    }
    const musicLabel = this.sound.muted ? `♪ ${eq} (MUTED) ♪` : `♪ ${eq} ♪`;
    drawCentered(cy + 10, musicLabel, [48, 196, 244], true);

    const stats = `BAGGED: ${this.killedCount}   •   SCORE: ${String(this.score).padStart(6, "0")}`;
    drawCentered(cy + 12, stats, NES.muted, false);

    // Footer hint on bottom border
    const footer = " [m] Chiptune   [c / Esc / Space] Back to the Hunt ";
    const fx = bx + Math.max(2, Math.floor((boxW - footer.length) / 2));
    buf.drawText(fx, by + boxH - 1, truncateText(footer, boxW - 4), NES.black, NES.yellow, {
      bold: true,
    });
  }
}
