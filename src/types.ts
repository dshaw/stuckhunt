export type SessionStatus = "loading" | "exited" | "stale" | "idle" | "active";

export type DuckVariant = "green" | "red" | "blue";

export type FilterMode = "all" | "stale" | "auto" | "idle" | "active";

export type GridDensity = 1 | 2 | 3 | 4;

export interface SessionInfo {
  sessionId: string;
  label: string;
  createdAtMs: number | null;
  ageLabel: string;
  isCurrent: boolean;
  isAutoNamed: boolean;
  shielded: boolean;
  hydrated: boolean;
  hydrating: boolean;
  windowCount: number;
  blockCount: number;
  activeWindowId: string | null;
  focusedBlockId: string | null;
  foregroundName: string | null;
  foregroundCwd: string | null;
  lastExit: number | null;
  programStatus: string | null;
  captureLines: string[];
  rawCapture: string;
  status: SessionStatus;
  staleScore: number;
  staleReasons: string[];
  duckVariant: DuckVariant;
  points: number;
  // Runtime UI state
  confirmArmed: boolean;
  dying?: boolean;
  killed?: boolean;
}

export interface RexWhoami {
  session_id?: string;
  window_id?: string;
  block_id?: string;
  host_id?: string;
  session_count?: number;
}

export interface RexClientInfo {
  client_id: string;
  info?: {
    kind?: string;
    name?: string;
    label?: string;
    platform?: string;
  };
  connection_state?: string;
}
