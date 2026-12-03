# 🦆 Stuck Hunt

An N-up [Rex](https://www.superlogical.com/rex) session viewer & Duck Hunt cleanup game that runs **right inside Rex** (in a terminal pane or floating overlay). Zero external runtime dependencies.

## Features

- **N-up live terminal grid** (`1×1`, `2×2`, `3×3`, `4×4`) with live `rex capture` previews, session age (decoded from UUIDv7 IDs), foreground process, and `cwd`.
- **Full-bleed `[1×1]` Zoom (`k`)**: expand any session full-screen with scrollback (`↑`/`↓`) and `←`/`→` session flipping, then toggle straight back to your N-up grid.
- **Stale / stuck detection**: flags exited processes, auto-generated names (e.g. `arid-mesa`), blank prompts, and idle shells.
- **Classic NES Duck Hunt animations & 8-bit SFX**:
  - 24-bit Unicode half-block pixel-art ducks (Mallard, Red, Blue) & Hound Dog
  - CRT Zapper white-flash on shot, feather burst, spiral plunge, and triumphant dog rising behind the grass holding your bagged session
  - Occasional laughing hound popping up behind the grass when you idle, miss, shoot a shielded session, or back off an active process
  - Synthesized 8-bit WAV SFX on macOS (`afplay`, mute anytime with `m`)
- **Safety first**:
  - **Live Fire** with one-key **Dry-Run** practice toggle (`d` or `--dry-run`)
  - Current Rex session (`REX_SESSION`) is auto-shielded
  - Active foreground processes (`nvim`, `claude`, etc.) require a double-tap shot to confirm
  - Shield/lock any session (`s` or right-click)
- **Triage keepers without leaving Rex**: Jump to session in Rex.app (`j`), inline rename (`r`), or `[1×1]` zoom (`k`).

## Requirements

- [Rex](https://www.superlogical.com/rex) (`rex` CLI on `PATH`)
- [Bun](https://bun.sh) `>= 1.0` (only needed to run from source or compile the standalone binary)

## Install & Quick Start

### Homebrew (macOS — recommended, no Bun required)

```bash
brew install dshaw/tap/stuckhunt

# Safe dry-run against your real Rex sessions
stuckhunt --dry-run

# Live fire against your real Rex sessions
stuckhunt

# Try it with synthetic sessions (never touches Rex)
stuckhunt --demo
```

### From Source (requires [Bun](https://bun.sh))

```bash
git clone https://github.com/dshaw/stuckhunt.git
cd stuckhunt

bun run demo                 # synthetic demo sessions
./bin/stuckhunt --dry-run    # safe dry-run against real Rex sessions
./bin/stuckhunt              # live fire
bun link                     # optional: install `stuckhunt` onto PATH
```

## Launch Inside Rex (Floating Overlay)

Add to `~/.config/rex/init.lua`:

```lua
-- If installed via Homebrew (Apple Silicon: /opt/homebrew, Intel: /usr/local)
dofile("/opt/homebrew/share/stuckhunt/stuckhunt.lua").register()

-- Or if running from a local git clone:
-- dofile(os.getenv("HOME") .. "/path/to/stuckhunt/rex/stuckhunt.lua").register()
```

Then validate and reload Rex:

```bash
rex config check && rex config reload
```

Press **Shift+Cmd+D** (or search **Stuck Hunt** in Rex's Command Palette) to pop Stuck Hunt open as a floating layer over your active Rex window. Press `q` to close it and return right where you were.

You can pass options to `.register { ... }`:

```lua
dofile(os.getenv("HOME") .. "/path/to/stuckhunt/rex/stuckhunt.lua").register {
  key = "shift+cmd+d", -- false to disable keybinding (stays in Command Palette)
  dry_run = false,
  grid = 3,            -- 1, 2, 3, or 4
  mute = false,
}
```

## Controls

| Input | Action |
| --- | --- |
| `Space` / `Enter` / Left-Click | Shoot selected session |
| `↑ ↓ ← →` / Mouse hover | Aim crosshair (or prev/next & scroll in `[1×1]`) |
| `j` / Middle-Click | Jump to session in Rex.app |
| `k` | Toggle `[1×1]` Zoom view (`←`/`→` prev/next, `↑`/`↓` scroll) |
| `r` | Rename session inline |
| `s` / Right-Click | Toggle Shield |
| `g` | Cycle grid density (`1×1` / `2×2` / `3×3` / `4×4`) |
| `f` / `Tab` / `1`–`5` | Filter (`All` / `Stale` / `Auto` / `Idle` / `Active`) |
| `[` / `]` / `PgUp` / `PgDn` / Scroll | Switch pages (or scroll in `[1×1]`) |
| `d` | Toggle Dry-Run vs Live Fire |
| `m` | Mute / unmute 8-bit SFX |
| `R` | Refresh sessions from Rex |
| `?` | Help overlay |
| `q` / `Esc` | Quit (`Esc` unzooms from `[1×1]` first) |

## License

MIT © Dan Shaw ([@dshaw](https://x.com/dshaw))
