import { getSql } from "@/lib/db";

let schemaPromise: Promise<boolean> | null = null;

export async function ensureAppSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS eu_player_profiles (
        user_id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS eu_player_progress (
        user_id TEXT PRIMARY KEY,
        discovered_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        attempts JSONB NOT NULL DEFAULT '[]'::jsonb,
        hints_used INTEGER NOT NULL DEFAULT 0,
        daily_completions JSONB NOT NULL DEFAULT '{}'::jsonb,
        discovered_count INTEGER NOT NULL DEFAULT 6,
        chapters_completed INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS eu_leaderboard_entries (
        id BIGSERIAL PRIMARY KEY,
        board_type TEXT NOT NULL,
        date_key TEXT NOT NULL,
        player_key TEXT NOT NULL,
        user_id TEXT,
        display_name TEXT NOT NULL,
        score INTEGER NOT NULL,
        moves INTEGER NOT NULL DEFAULT 0,
        seconds INTEGER NOT NULL DEFAULT 0,
        discovered_count INTEGER NOT NULL DEFAULT 0,
        chapters_completed INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (board_type, date_key, player_key)
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_eu_lb_board_date_score
      ON eu_leaderboard_entries (board_type, date_key, score DESC, moves ASC, seconds ASC)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_eu_lb_user_id
      ON eu_leaderboard_entries (user_id)
    `;

    return true;
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });

  return schemaPromise;
}

export function sanitizeServerDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}
