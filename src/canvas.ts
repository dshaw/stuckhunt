export type RGB = readonly [number, number, number];

export interface Cell {
  ch: string;
  fg: RGB | null;
  bg: RGB | null;
  bold: boolean;
  dim: boolean;
}

export interface SpriteData {
  width: number;
  height: number;
  rows: string[];
}

export type Palette = Record<string, RGB | null>;

function rgbEq(a: RGB | null, b: RGB | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function blendRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

// Compute terminal display width of a single char/string (handles common wide emojis)
export function charWidth(ch: string): number {
  const cp = ch.codePointAt(0);
  if (cp === undefined) return 0;
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0;
  // Variation selectors & zero-width joiners
  if (cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
  // Common wide emoji / CJK blocks
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x9fff) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0x1f300 && cp <= 0x1faff && cp !== 0x1f6e1) ||
    (cp >= 0x2600 &&
      cp <= 0x27bf &&
      (cp === 0x26a0 || cp === 0x26a1 || cp === 0x2705 || cp === 0x274c))
  ) {
    return 2;
  }
  return 1;
}

export function truncateText(str: string, maxCols: number): string {
  if (maxCols <= 0) return "";
  let out = "";
  let cols = 0;
  for (const ch of str) {
    const w = charWidth(ch);
    if (cols + w > maxCols) {
      if (maxCols >= 2 && cols >= maxCols - 1) {
        out = out.slice(0, -1) + "…";
      } else if (cols < maxCols) {
        out += "…";
      }
      break;
    }
    out += ch;
    cols += w;
  }
  return out;
}

export class TerminalBuffer {
  readonly width: number;
  readonly height: number;
  private cells: Cell[];

  constructor(width: number, height: number, defaultBg: RGB | null = null) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.cells = new Array(this.width * this.height);
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] = { ch: " ", fg: null, bg: defaultBg, bold: false, dim: false };
    }
  }

  private idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  getBg(x: number, y: number): RGB | null {
    if (!this.inBounds(x, y)) return null;
    return this.cells[this.idx(x, y)]!.bg;
  }

  setCell(
    x: number,
    y: number,
    ch: string,
    fg: RGB | null,
    bg: RGB | null,
    bold = false,
    dim = false,
  ): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (!this.inBounds(xi, yi)) return;
    const c = this.cells[this.idx(xi, yi)]!;
    c.ch = ch;
    c.fg = fg;
    c.bg = bg;
    c.bold = bold;
    c.dim = dim;
  }

  fillRect(x: number, y: number, w: number, h: number, bg: RGB | null, ch = " ", fg: RGB | null = null): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    for (let row = y0; row < y1; row++) {
      for (let col = x0; col < x1; col++) {
        const c = this.cells[this.idx(col, row)]!;
        c.ch = ch;
        c.fg = fg;
        c.bg = bg;
        c.bold = false;
        c.dim = false;
      }
    }
  }

  drawText(
    x: number,
    y: number,
    text: string,
    fg: RGB | null,
    bg?: RGB | null,
    opts?: { bold?: boolean; dim?: boolean; maxWidth?: number },
  ): void {
    const yi = Math.floor(y);
    if (yi < 0 || yi >= this.height) return;
    const maxW = opts?.maxWidth ?? this.width - Math.floor(x);
    if (maxW <= 0) return;

    let col = Math.floor(x);
    let used = 0;
    const bold = opts?.bold ?? false;
    const dim = opts?.dim ?? false;

    for (const ch of text) {
      const w = charWidth(ch);
      if (w === 0) continue;
      if (used + w > maxW) break;
      if (col >= 0 && col < this.width) {
        const existingBg = this.cells[this.idx(col, yi)]!.bg;
        const cellBg = bg === undefined ? existingBg : bg;
        this.setCell(col, yi, ch, fg, cellBg, bold, dim);
        if (w === 2 && col + 1 < this.width) {
          // Placeholder for second half of wide glyph
          this.setCell(col + 1, yi, "", fg, cellBg, bold, dim);
        }
      }
      col += w;
      used += w;
    }
  }

  drawBox(
    x: number,
    y: number,
    w: number,
    h: number,
    borderFg: RGB,
    bg: RGB | null,
    style: "single" | "double" | "heavy" | "rounded" = "rounded",
  ): void {
    if (w < 2 || h < 2) return;
    const chars =
      style === "double"
        ? { tl: "╔", tr: "╗", bl: "╚", br: "╝", hz: "═", vt: "║" }
        : style === "heavy"
          ? { tl: "┏", tr: "┓", bl: "┗", br: "┛", hz: "━", vt: "┃" }
          : style === "single"
            ? { tl: "┌", tr: "┐", bl: "└", br: "┘", hz: "─", vt: "│" }
            : { tl: "╭", tr: "╮", bl: "╰", br: "╯", hz: "─", vt: "│" };

    if (bg !== null) {
      this.fillRect(x, y, w, h, bg);
    }

    const x1 = x + w - 1;
    const y1 = y + h - 1;
    this.setCell(x, y, chars.tl, borderFg, bg ?? this.getBg(x, y));
    this.setCell(x1, y, chars.tr, borderFg, bg ?? this.getBg(x1, y));
    this.setCell(x, y1, chars.bl, borderFg, bg ?? this.getBg(x, y1));
    this.setCell(x1, y1, chars.br, borderFg, bg ?? this.getBg(x1, y1));

    for (let col = x + 1; col < x1; col++) {
      this.setCell(col, y, chars.hz, borderFg, bg ?? this.getBg(col, y));
      this.setCell(col, y1, chars.hz, borderFg, bg ?? this.getBg(col, y1));
    }
    for (let row = y + 1; row < y1; row++) {
      this.setCell(x, row, chars.vt, borderFg, bg ?? this.getBg(x, row));
      this.setCell(x1, row, chars.vt, borderFg, bg ?? this.getBg(x1, row));
    }
  }

  /**
   * Draw a pixel-art sprite using Unicode half-blocks (▀ / ▄) so each terminal
   * cell carries 2 vertical pixels. Transparent pixels preserve the cell's bg.
   */
  drawSprite(
    cellX: number,
    cellY: number,
    sprite: SpriteData,
    palette: Palette,
    flipX = false,
  ): void {
    const startX = Math.floor(cellX);
    const startY = Math.floor(cellY);
    const rows = sprite.rows;
    const h = sprite.height;
    const w = sprite.width;

    for (let py = 0; py < h; py += 2) {
      const ty = startY + (py >> 1);
      if (ty < 0 || ty >= this.height) continue;

      const topRow = rows[py] ?? "";
      const botRow = rows[py + 1] ?? "";

      for (let px = 0; px < w; px++) {
        const tx = startX + px;
        if (tx < 0 || tx >= this.width) continue;

        const sx = flipX ? w - 1 - px : px;
        const topCh = topRow[sx] ?? ".";
        const botCh = botRow[sx] ?? ".";

        const topCol = palette[topCh] ?? null;
        const botCol = palette[botCh] ?? null;

        if (!topCol && !botCol) continue;

        const underBg = this.getBg(tx, ty);
        if (topCol && botCol) {
          if (rgbEq(topCol, botCol)) {
            this.setCell(tx, ty, " ", topCol, topCol);
          } else {
            this.setCell(tx, ty, "▀", topCol, botCol);
          }
        } else if (topCol) {
          this.setCell(tx, ty, "▀", topCol, underBg);
        } else if (botCol) {
          this.setCell(tx, ty, "▄", botCol, underBg);
        }
      }
    }
  }

  /**
   * Render entire buffer into a single synchronized ANSI output string.
   */
  render(): string {
    const out: string[] = ["\x1b[?2026h\x1b[H"];
    let curFg: RGB | null = null;
    let curBg: RGB | null = null;
    let curBold = false;
    let curDim = false;
    let styleInitialized = false;

    for (let y = 0; y < this.height; y++) {
      if (y > 0) {
        out.push(`\x1b[${y + 1};1H`);
      }
      for (let x = 0; x < this.width; x++) {
        const c = this.cells[this.idx(x, y)]!;
        if (c.ch === "") continue; // trailing half of wide glyph

        const fgChanged = !styleInitialized || !rgbEq(c.fg, curFg);
        const bgChanged = !styleInitialized || !rgbEq(c.bg, curBg);
        const attrChanged = !styleInitialized || c.bold !== curBold || c.dim !== curDim;

        if (fgChanged || bgChanged || attrChanged) {
          const codes: string[] = [];
          if (attrChanged) {
            // Reset attrs cleanly when turning off bold/dim
            if ((curBold && !c.bold) || (curDim && !c.dim)) {
              codes.push("0");
              curFg = null;
              curBg = null;
              curBold = false;
              curDim = false;
            }
            if (c.bold && !curBold) codes.push("1");
            if (c.dim && !curDim) codes.push("2");
          }
          if (!rgbEq(c.fg, curFg)) {
            codes.push(c.fg ? `38;2;${c.fg[0]};${c.fg[1]};${c.fg[2]}` : "39");
          }
          if (!rgbEq(c.bg, curBg)) {
            codes.push(c.bg ? `48;2;${c.bg[0]};${c.bg[1]};${c.bg[2]}` : "49");
          }
          if (codes.length > 0) {
            out.push(`\x1b[${codes.join(";")}m`);
          }
          curFg = c.fg;
          curBg = c.bg;
          curBold = c.bold;
          curDim = c.dim;
          styleInitialized = true;
        }
        out.push(c.ch);
      }
    }

    out.push("\x1b[0m\x1b[?2026l");
    return out.join("");
  }
}
