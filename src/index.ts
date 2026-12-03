import { DemoRexBackend, LiveRexBackend } from "./rex.ts";
import { StuckHuntTui } from "./tui.ts";
import type { GridDensity } from "./types.ts";

function printHelp(): void {
  console.log(`🦆 Stuck Hunt — N-up Rex session viewer & Duck Hunt cleanup game

Usage:
  stuckhunt [options]

Options:
  --dry-run, -d      Start in safe practice mode (no sessions are killed)
  --demo             Run with sample sessions (does not connect to Rex)
  --grid <1|2|3|4>   Initial N-up grid density (default: 3 -> 3x3)
  --mute, -m         Start with 8-bit sound effects muted
  --help, -h         Show this help

Controls inside Stuck Hunt:
  Space / Enter / Click   Shoot selected session (triggers Duck Hunt animation!)
  Arrows / Mouse          Aim crosshair across N-up grid
  j / Middle-Click        Jump to session in Rex.app
  k                       Toggle [1x1] Zoom view
  r                       Rename session inline
  s / Right-Click         Shield / unshield session
  g                       Cycle grid density (1x1 -> 2x2 -> 3x3 -> 4x4)
  f / Tab / 1-5           Filter sessions (All / Stale / Auto / Idle / Active)
  [ / ] / PgUp / PgDn     Switch pages
  d                       Toggle Dry-Run vs Live Fire
  m                       Mute / unmute 8-bit SFX
  R                       Refresh sessions
  ?                       Help overlay
  q / Esc                 Quit`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let dryRun = false;
  let demo = false;
  let muted = false;
  let initialGrid: GridDensity = 3;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--dry-run" || arg === "-d") {
      dryRun = true;
    } else if (arg === "--demo") {
      demo = true;
    } else if (arg === "--mute" || arg === "-m") {
      muted = true;
    } else if (arg === "--grid" && args[i + 1]) {
      const n = Number(args[++i]);
      if (n === 1 || n === 2 || n === 3 || n === 4) {
        initialGrid = n;
      }
    }
  }

  const backend = demo ? new DemoRexBackend() : new LiveRexBackend();
  const tui = new StuckHuntTui({
    backend,
    dryRun,
    muted,
    initialGrid,
  });

  await tui.start();
}

main().catch((err) => {
  process.stdout.write("\x1b[?1049l\x1b[?25h\x1b[0m");
  console.error("stuckhunt error:", err);
  process.exit(1);
});
