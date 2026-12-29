export interface WorkspaceToken {
  instanceId: string;
  itemId: string;
  /** Percentage coordinates (0–100) within the workspace for responsive legibility */
  xPct: number;
  yPct: number;
  justSpawned?: boolean;
}

export interface ParticleBurst {
  id: string;
  xPct: number;
  yPct: number;
  color: string;
  emoji?: string;
}

export interface FeedbackBanner {
  id: string;
  kind: "new" | "repeat" | "dead-end" | "info";
  title: string;
  subtitle: string;
  emoji: string;
  itemId?: string;
}

export interface AuthUserSummary {
  id: string;
  name: string;
  email: string;
}
