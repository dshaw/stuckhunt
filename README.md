<div align="center">

# 🦆 Stuck Hunt

### Rex session cleanup game

An N-up [Rex](https://www.superlogical.com/rex) session viewer & Duck Hunt cleanup game that runs **right inside Rex** — zero external runtime dependencies.

<br />

<img src="assets/sizzle.gif" alt="Stuck Hunt live N-up session cleanup sizzle reel" width="820" />

</div>

<p align="center">
  <img src="assets/grass-divider.png" alt="NES marsh grass divider" width="820" />
</p>

## Meet the Flock

<p align="center">
  <img src="assets/cast-strip.png" alt="Stuck Hunt pixel-art ducks and hound dog sprites" width="820" />
</p>

- **N-up live terminal grid** (`1×1`, `2×2`, `3×3`, `4×4`) with live `rex capture` previews, session age (decoded from UUIDv7 IDs), foreground process, and `cwd`.
- **Full-bleed `[1×1]` Zoom (`k`)**: expand any session full-screen with scrollback (`↑`/`↓`) and `←`/`→` session flipping, then toggle right back to your N-up grid.
- **Stale / stuck heuristics**: flags exited processes, auto-generated Rex names (e.g. `arid-mesa`), blank prompts, and idle shells.
- **Classic NES Duck Hunt juice & 8-bit SFX**:
  - 24-bit Unicode half-block pixel art rendered directly inside Rex
  - CRT Zapper white-flash, shocked duck + feather burst, spiral plunge, and the triumphant hound rising behind the grass with your bagged session
  - Occasional laughing hound popping up behind the grass (empty paws!) when you idle, miss, shoot a shielded session, or back off an active process
  - Synthesized 8-bit WAV SFX on macOS (`afplay`, mute anytime with `m`)
- **Safety first**:
  - **Live Fire** with one-key **Dry-Run** practice toggle (`d` or `--dry-run`)
  - Current Rex session (`REX_SESSION`) is auto-shielded (and if launched in a fresh auto-named single-pane session, automatically renames itself to `stuckhunt`)
  - Active foreground processes (`nvim`, `claude`, etc.) require a double-tap shot to confirm
  - Shield/lock any keeper (`s` or right-click)

---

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

### From Source (requires [Bun](https://bun.sh) >= 1.0)

```bash
git clone https://github.com/dshaw/stuckhunt.git
cd stuckhunt

bun run demo                 # synthetic demo sessions
./bin/stuckhunt --dry-run    # safe dry-run against real Rex sessions
./bin/stuckhunt              # live fire
bun link                     # optional: install `stuckhunt` onto PATH
```

## Launch Inside Rex (Floating Overlay)

Add one line to `~/.config/rex/init.lua`:

```lua
-- If installed via Homebrew (Apple Silicon: /opt/homebrew, Intel: /usr/local)
dofile("/opt/homebrew/opt/stuckhunt/share/stuckhunt/stuckhunt.lua").register()

-- Or if running from a local git clone:
-- dofile(os.getenv("HOME") .. "/path/to/stuckhunt/rex/stuckhunt.lua").register()
```

Then validate and reload Rex:

```bash
rex config check && rex config reload
```

Press **Shift+Cmd+D** (or search **Stuck Hunt** in Rex's Command Palette) to pop Stuck Hunt open as a floating layer right over your active Rex window. Press `q` to close it and drop straight back into your work.

Custom options:

```lua
dofile("/opt/homebrew/opt/stuckhunt/share/stuckhunt/stuckhunt.lua").register {
  key = "shift+cmd+d", -- false to disable keybinding (stays in Command Palette)
  dry_run = false,
  grid = 3,            -- 1, 2, 3, or 4
  mute = false,
}
```

## CLI Options

| Flag | Description |
| --- | --- |
| `--dry-run`, `-d` | Start in safe practice mode (no sessions are killed or auto-renamed) |
| `--demo` | Run with synthetic sample sessions (does not connect to Rex) |
| `--grid <1\|2\|3\|4>` | Initial N-up grid density (default: `3` → `3×3`) |
| `--mute`, `-m` | Start with 8-bit sound effects muted |
| `--help`, `-h` | Show CLI usage help |

## Controls

| Input | Action |
| --- | --- |
| `Space` / `Enter` / Left-Click | Shoot selected session |
| `↑ ↓ ← →` / Mouse hover | Aim crosshair (in `[1×1]`: `←`/`→` prev/next session, `↑`/`↓` scroll) |
| `j` / Middle-Click | Jump to session in Rex.app |
| `k` | Toggle `[1×1]` Zoom view |
| `r` | Rename session inline |
| `s` / Right-Click | Toggle Shield (protects session) |
| `g` | Cycle grid density (`1×1` → `2×2` → `3×3` → `4×4`) |
| `f` / `Tab` / `1`–`5` | Filter (`All` / `Stale` / `Auto` / `Idle` / `Active`) |
| `[` / `]` / `PgUp` / `PgDn` / Scroll | Switch pages (or scroll capture in `[1×1]`) |
| `d` | Toggle Dry-Run vs Live Fire |
| `m` | Mute / unmute 8-bit SFX |
| `R` | Refresh sessions from Rex |
| `?` | Help overlay |
| `q` / `Esc` | Quit (`Esc` disarms active warning or unzooms from `[1×1]` first) |

<p align="center">
  <img src="assets/grass-divider.png" alt="NES marsh grass footer" width="820" />
</p>

<div align="center">

<sub>MIT © Dan Shaw (<a href="https://x.com/dshaw">@dshaw</a>) · Social preview card in <a href="assets/social-preview.png">assets/social-preview.png</a></sub>

</div>
