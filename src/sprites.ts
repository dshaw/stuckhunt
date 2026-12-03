import type { Palette, RGB, SpriteData } from "./canvas.ts";
import type { DuckVariant } from "./types.ts";

// Classic NES Duck Hunt Color Palette
export const NES = {
  skyBg: [16, 23, 38] as RGB,
  skyHeader: [24, 52, 96] as RGB,
  nesSkyBlue: [92, 168, 252] as RGB,
  cardBg: [20, 27, 42] as RGB,
  cardBgHover: [28, 39, 60] as RGB,
  cardBgStale: [24, 31, 44] as RGB,
  cardBgShield: [22, 34, 48] as RGB,
  cardBgActive: [22, 29, 44] as RGB,
  cardBgFlash: [252, 252, 252] as RGB,
  cardBgShot: [10, 14, 22] as RGB,
  hudBg: [10, 14, 18] as RGB,
  grassBright: [136, 216, 0] as RGB,
  grassMid: [64, 168, 16] as RGB,
  grassDark: [16, 108, 16] as RGB,
  dirtLight: [200, 136, 56] as RGB,
  dirtDark: [136, 80, 24] as RGB,
  white: [252, 252, 252] as RGB,
  black: [12, 12, 16] as RGB,
  yellow: [252, 216, 56] as RGB,
  orange: [252, 148, 36] as RGB,
  red: [240, 68, 56] as RGB,
  cyan: [88, 216, 252] as RGB,
  green: [80, 220, 100] as RGB,
  muted: [122, 138, 164] as RGB,
  dimText: [88, 102, 126] as RGB,
  termText: [200, 212, 228] as RGB,
  borderNormal: [56, 72, 102] as RGB,
  borderSelected: [252, 216, 56] as RGB,
  borderStale: [252, 148, 36] as RGB,
  borderExited: [240, 68, 56] as RGB,
  borderShield: [88, 216, 252] as RGB,
  borderActive: [80, 200, 120] as RGB,
} as const;

function makeSprite(rows: string[]): SpriteData {
  const width = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => r.padEnd(width, "."));
  return { width, height: padded.length, rows: padded };
}

// ============================================================================
// Duck Palettes (Authentic NES Green Mallard, Red Duck, Blue/Black Duck)
// ============================================================================

export const DUCK_PALETTES: Record<DuckVariant, Palette> = {
  green: {
    ".": null,
    H: [0, 148, 56],     // Mallard emerald head
    h: [48, 204, 96],    // Head sheen
    W: [164, 96, 36],    // Warm brown wing
    w: [92, 48, 16],     // Dark brown feather shade
    B: [216, 148, 72],   // Light tan chest/body
    b: [140, 82, 32],    // Belly shade
    C: [252, 252, 252],  // Crisp white eye / neck ring / wingbar
    E: [12, 12, 16],     // Jet black eye pupil & feather line
    K: [248, 128, 48],   // Classic NES orange bill & feet
    k: [252, 188, 76],   // Bill highlight
  },
  red: {
    ".": null,
    H: [216, 36, 44],    // Crimson duck head
    h: [252, 92, 92],    // Head highlight
    W: [188, 28, 40],    // Scarlet wing
    w: [104, 16, 28],    // Deep burgundy shade
    B: [60, 62, 82],     // Slate-charcoal chest
    b: [32, 34, 48],     // Dark belly
    C: [252, 252, 252],  // White eye / collar / wingbar
    E: [12, 12, 16],     // Pupil & outline
    K: [252, 188, 40],   // Golden bill & feet
    k: [252, 232, 112],  // Bill highlight
  },
  blue: {
    ".": null,
    H: [48, 88, 232],    // Cobalt blue head
    h: [96, 148, 252],   // Head sheen
    W: [164, 56, 224],   // NES magenta-violet wing
    w: [84, 24, 132],    // Deep purple shade
    B: [36, 44, 92],     // Dark indigo body
    b: [20, 24, 52],     // Deep navy shade
    C: [252, 252, 252],  // White eye / collar / wingbar
    E: [12, 12, 16],     // Pupil & outline
    K: [252, 152, 56],   // Orange-gold bill & feet
    k: [252, 212, 96],   // Bill highlight
  },
};

// Flying Duck — Wings Swept High (22x16 -> 22x8 cells)
export const SPRITE_DUCK_FLY_UP = makeSprite([
  "....ww................",
  "...wWWw...............",
  "..wWWWWw..............",
  "..wWWCWWw......hHH....",
  "...wWWCWWw....HhhHH...",
  "...wWWWWWWw...HCEHH...",
  "....wWWWWWWw..HCEHHkk.",
  ".w...wWWCWWWw.HHHHKKKk",
  "wBw...wWWWWWWwCCHHKKK.",
  "wBBw..BBBBBBBBCCHHH...",
  ".wBBBBBBBBBBBBBCH.....",
  "..wBBBBBBBBBBBBb......",
  "...wwbBBBBBBBbb.......",
  ".....wwbbbbbww........",
  "......K...K...........",
  ".....KK..KK...........",
]);

// Flying Duck — Wings Extended Mid (22x16 -> 22x8 cells)
export const SPRITE_DUCK_FLY_MID = makeSprite([
  "......................",
  "......................",
  "......................",
  "...............hHH....",
  "..............HhhHH...",
  "...wwwwwww....HCEHH...",
  "..wWWWWWWWw...HCEHHkk.",
  ".wWWCWWWWWWw..HHHHKKKk",
  "wBWWWCWWWWWWw.CCHHKKK.",
  "wBBwWWWWWWWWWwCCHHH...",
  ".wBBbBBBBBBBBBBCH.....",
  "..wBBBBBBBBBBBBb......",
  "...wwbBBBBBBBbb.......",
  ".....wwbbbbbww........",
  "......K...K...........",
  ".....KK..KK...........",
]);

// Flying Duck — Wings Swept Down (22x16 -> 22x8 cells)
export const SPRITE_DUCK_FLY_DOWN = makeSprite([
  "......................",
  "......................",
  "......................",
  "...............hHH....",
  "..............HhhHH...",
  "..............HCEHH...",
  "..............HCEHHkk.",
  ".w............HHHHKKKk",
  "wBw..bbbbbb...CCHHKKK.",
  "wBBwbBBBBBBBBBCCHHH...",
  ".wBBBBWWWWWBBBBCH.....",
  "..wbbWWWCWWWBBBb......",
  "....wWWWCWWWWbb.......",
  "....wWWWWWWWw.........",
  ".....wWWWWWw.K........",
  "......wwwww.KK........",
]);

// Iconic NES Shocked / Hit Duck — Two distinct wide bug-eyes, swept ruffled wings! (22x16 -> 22x8 cells)
export const SPRITE_DUCK_HIT = makeSprite([
  "........hHHH..........",
  ".......HhhhhH.........",
  "......HCCCHCCCH.......",
  "......HCECHCECH.......",
  "......HCECHCECH.......",
  ".ww....HkKKKkH....ww..",
  "wWWw...HHKKKHH...wWWw.",
  "wWWWw...HCCCH...wWWWw.",
  "wWWCWw.BBBBBBB.wWCWWw.",
  ".wWWWWBBBBBBBBBWWWWw..",
  "..wWWWBBBBBBBBBWWWw...",
  "...wwwbBBBBBBBbwww....",
  "......bBBBBBBBb.......",
  ".......bbbbbbb........",
  ".......K.....K........",
  "......KKK...KKK.......",
]);

// Falling Duck Frame 1 — Head-first nose dive, wings trailing upward in the wind! (18x16 -> 18x8 cells)
export const SPRITE_DUCK_FALL_1 = makeSprite([
  ".....KK....KK.....",
  ".ww...K....K...ww.",
  "wWWw..wbbbbw..wWWw",
  "wWCWwBBBBBBBBwWCWw",
  ".wWWWBBBBBBBBWWWw.",
  "..wWWBBBBBBBBWWw..",
  "...wwBBBBBBBBww...",
  ".....bBBBBBBb.....",
  "......CCCCCC......",
  ".....HCHHHCHC.....",
  ".....HCEHHCEH.....",
  ".....HCEHHCEH.....",
  "......HHHHHH......",
  ".......kKKk.......",
  "........KK........",
  "........KK........",
]);

// Falling Duck Frame 2 — Spinning profile tumble! (18x16 -> 18x8 cells)
export const SPRITE_DUCK_FALL_2 = makeSprite([
  "......KK..KK......",
  ".......K..K.......",
  "....wwbbbbbbww....",
  "...wWWBBBBBBWWw...",
  "...wWCBBBBBBCWw...",
  "....wWBBBBBBWw....",
  "....wWBBBBBBWw....",
  ".....bBBBBBBb.....",
  "......CCCCCC......",
  ".....HCHHHCHC.....",
  ".....HCEHHCEH.....",
  ".....HCEHHCEH.....",
  "......HHHHHH......",
  ".......kKKk.......",
  "........KK........",
  "..................",
]);

// Compact Card-Corner Mini Ducks (12x8 -> 12x4 cells)
export const SPRITE_MINI_DUCK_UP = makeSprite([
  "..wW....hH..",
  ".wWWw..HCEH.",
  "..wWWw.HHKKk",
  "wBWWWWCCHKK.",
  ".wBBBBBBH...",
  "..bbbbbb....",
  "...K..K.....",
  "............",
]);

export const SPRITE_MINI_DUCK_DOWN = makeSprite([
  "........hH..",
  ".......HCEH.",
  ".......HHKKk",
  "wBbbbbCCHKK.",
  ".wBWWWWBH...",
  "..wWWWWw....",
  "...ww.K.....",
  "............",
]);

export const SPRITE_MINI_DUCK = SPRITE_MINI_DUCK_UP;

// ============================================================================
// Iconic NES Duck Hunt Hound Dog!
// ============================================================================

export const DOG_PALETTE: Palette = {
  ".": null,
  O: [200, 76, 12],    // Iconic NES burnt orange-brown fur (#C84C0C)
  D: [148, 48, 8],     // Deeper warm fur shadow
  T: [232, 140, 64],   // Warm highlight / paw pads
  W: [252, 252, 252],  // Crisp white eyes / freckled muzzle / duck wing
  N: [12, 12, 16],     // Jet black ears / pupils / nose / grin / duck body
  P: [248, 112, 140],  // Laughing pink tongue
  H: [40, 120, 24],    // Classic NES mallard green duck head
  h: [72, 168, 48],    // Mallard head highlight
  K: [248, 120, 88],   // Classic NES coral-orange beak & duck feet
};

// Iconic NES Duck Hunt Dog holding up a mallard duck by the neck! (36x24 -> 36x12 cells)
export const SPRITE_DOG_HOLD = makeSprite([
  "........OOO..OOO...........hHH......",
  "......NNNOOOOOONNN........HHWHHKK...",
  "....NNNNNOOOOOONNNNN......HHNNHKKK..",
  "...NNNN.OWWWOWWWO.NNNN....HHHHHK....",
  "...NNN..OWNOOOWNO..NNN.....HHHH.....",
  "...NNN..OWNOOOWNO..NNN.....OOON.....",
  "...NN...OWNOOOWNO...NN....OOONOO....",
  "...NN..WWWWNNNNWWWW..N...OOONNO.....",
  "...N..WWWNWWNNWWNWWW....OOONNNN.....",
  "......WWWWWWWWWWWWWW...OOO.NNNNN....",
  "......WWNWWWWWWWNWWW..OOO..NNWWNN...",
  ".......WWNNNNNNNNWW..OOO...NNWWWN...",
  "........ONNNNNNNNO..OOO...NNWWWWNN..",
  ".......OONNNNNNNNOOOOO....NNWWWKNN..",
  "......OOONNNNNNNNOOOO....NNWWKKKWN..",
  ".....OOOOONNNNNNOOOO.....NNWKKK.KK..",
  "....OOOOOONNNNNOOOO......NNW.KK.K...",
  "...OOOOOONOOOOONOO.......NN..K......",
  "...OOOO.NOOOOOON.........N..........",
  "...OOOO.NOOOOOON....................",
  "...OOOO.NOOOOOON....................",
  "...DDDD.NOOOOOON....................",
  "........NOOOOOON....................",
  "........NDDDDDDN....................",
]);

// Iconic NES Laughing Hound — Frame 1 (symmetrical happy ^ ^ eyes, giggling paws! 26x20 -> 26x10 cells)
export const SPRITE_DOG_LAUGH_1 = makeSprite([
  ".......OOO....OOO.........",
  ".....NNNOOOOOOONNN........",
  "...NNNNNOOOOOOONNNNN......",
  "...NNN.OONNOOONNOO.NNN....",
  "...NNN.ONOONNOONOO.NNN....",
  "...NN..OOOOOOOOOOO..NN....",
  "...NN.WWWWNNNNNWWWW.NN....",
  "...N..WWWNWWWWWWNWW..N....",
  "......WWWWWWWWWWWWW.......",
  ".......WWNNNNNNNWW........",
  "......OOONNPPPPNOOO.......",
  ".....OOOONPPPPPPNOOO......",
  "....OOOONNNTTTNNNNOOO.....",
  "...OOOOONOTTTOTTONOOOO....",
  "...OOOO.NOOOOOOOON.OOO....",
  "...OOO..NOOOOOOOON..OO....",
  "...DDD..NOOOOOOOON..DD....",
  "........NOOOOOOOON........",
  "........NOOOOOOOON........",
  "........NDDDDDDDDN........",
]);

// Iconic NES Laughing Hound — Frame 2 (ears bounced up, shoulders shaking, paws giggling!)
export const SPRITE_DOG_LAUGH_2 = makeSprite([
  ".....NNNOO....OONNN.......",
  "...NNNNNOOOOOOONNNNN......",
  "..NNNN.OONNOOONNOO.NNNN...",
  "..NNN..ONOONNOONOO..NNN...",
  "..NN...OOOOOOOOOOO...NN...",
  "..N...WWWWNNNNNWWWW...N...",
  "......WWWNWWWWWWNWW.......",
  "......WWWWWWWWWWWWW.......",
  ".......WWNNNNNNNWW........",
  "......OOONNNNNNNNOO.......",
  ".....OOOONPPPPPPNOOO......",
  "....OOOONNTTTTTNNNOOO.....",
  "...OOOOONOTTTOTTONOOOO....",
  "...OOOO.NOOOOOOOON.OOO....",
  "...OOO..NOOOOOOOON..OO....",
  "...DDD..NOOOOOOOON..DD....",
  "........NOOOOOOOON........",
  "........NOOOOOOOON........",
  "........NOOOOOOOON........",
  "........NDDDDDDDDN........",
]);

// Lush organic NES marsh grass strip with varied blade heights (32x6 -> 32x3 cells)
export const GRASS_PALETTE: Palette = {
  ".": null,
  L: NES.grassBright,
  M: NES.grassMid,
  D: NES.grassDark,
  S: NES.dirtLight,
  B: NES.dirtDark,
};

export const SPRITE_GRASS_TILE = makeSprite([
  "..L.......L.........L.....L.....",
  "..LL..L...LM....L...LL....LM..L.",
  ".LLL..LM..MM.L..LL..LLM.L.MM..LL",
  "LLMMLMMMDMMDLL.LMMLMMMMDLLMMDMLM",
  "MMMDMMDDDMDDMMMDMMDDDMDDMMMDMMDD",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
]);

export const SPRITE_BUSH = makeSprite([
  "....LL......",
  "..LLMMLL....",
  ".LMMMMMML...",
  "LMMMDMMMMLL.",
  "MMDDDDDMMML.",
  "DDDDDDDDDDD.",
  "BBBBBBBBBBB.",
  "BBBBBBBBBBB.",
]);

// ============================================================================
// Dan Shaw (@dshaw) Fierce Rainbow Unicorn Emblem (34x34 -> 34x17 cells)
// ============================================================================

export const UNICORN_PALETTE: Palette = {
  ".": null,
  M: [122, 8, 56],     // Deep magenta-maroon outline
  D: [182, 46, 106],   // Rose-magenta shadow
  S: [222, 108, 152],  // Soft rose cheek shade
  P: [244, 158, 194],  // Bubblegum pink face
  L: [252, 204, 224],  // Soft pink highlight
  W: [252, 252, 252],  // Fierce white eye glint & teeth
  V: [164, 72, 188],   // Violet mane
  R: [232, 62, 92],    // Crimson-red mane edge
  O: [252, 148, 56],   // Orange mane
  Y: [252, 236, 72],   // Electric yellow mane
  G: [104, 212, 68],   // Lime green mane
  C: [48, 196, 244],   // Electric cyan mane
  K: [252, 196, 44],   // Golden spiral horn
};

export const SPRITE_UNICORN = makeSprite([
  "..................................",
  "................SSS...M...........",
  "..........MMMOKKOYYYOMV..........M",
  ".........MMMKYYYYKOOYSG........MSM",
  ".....MDROOKKOOKKKOSMYOGM.M....MOM.",
  "......MMRSOOOKKKKMPSYKGGMM..MMOM..",
  ".....MSSSOOOOOKOMPPSYYGGGMMMSOM...",
  "...MMDDSSOOSSWWWSLPSYYSVGMMOOM....",
  ".MDMMMMVSSSWWLLLLLPMOYSVMPOSM.....",
  "MMCSSSSSSWLLLLLLLLLLSKSCMSSGM.....",
  "..MCPPPSLLLLLLLLLLLLLSGGCMGSMM....",
  "..MMVCVPLLLLLLLLLLLLLPGGCVGGGM....",
  "..CCCVPLLLLLLLLLLLPSLPVCCCCCMM....",
  "..MVVSLLLLLLPPLLLLSSSLSCCCCMMM....",
  "...MMLLLLLLLSLLLLLSWMLWPPCCCMM....",
  "....SLLLLLLLSLLLLLSMMLWLLLMMM.....",
  "...MPLLLLLLLSLLLLLPSMPLPLLP.......",
  "...MPLLPLLLLMPLLLLLLLSPPLLMM......",
  "...MPLWSLLLLSSPLLLLLLLLLPLP.......",
  "...MPLMPLLLLLSMSPPLLLLLLLPLM......",
  "....MSMLLLLLLLLPSSPLLLLLLSLW......",
  "....MMMLLLLLLLLLLPSLLLLLLPLWM.....",
  ".....MSLLSLLLLLLLMMPLLLLPSPLM.....",
  "......SLLMLLLLLLMM.MLPPPLMPPSM....",
  "......MLPMLLLLLWM..MPSSPLMSSLS....",
  ".......SPMLLLLLWM...PMWMSPWSLM....",
  ".......MSMPLLLLWM..MPPWMSLPLPM....",
  "........MMPLLLLLM...SSDMWSLLPM....",
  ".........MSLLLLLM...MMSMMMSMM.....",
  "..........MSLLLLP....MMM.MMM......",
  "...........MMPLLLM................",
  "............MMMSLPM...............",
  "..............MMMMMM..............",
  ".................MMMM.............",
]);
