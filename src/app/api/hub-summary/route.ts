import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureAppSchema } from "@/lib/db-schema";
import type { DailyRunResult } from "@/lib/game/storage";
import type { GameProgressReport } from "@/lib/hub-bridge";

/**
 * Standardized hub summary endpoint pulled by The Margin on launch, foreground,
 * sign-in, and game return so external browser play syncs into the native hub.
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { synced: false, reason: "unauthorized", reports: [] as GameProgressReport[] },
      { status: 401 },
    );
  }

  const rawDays = Number(req.nextUrl.searchParams.get("days") ?? 14);
  const days = Number.isFinite(rawDays) ? Math.min(60, Math.max(1, Math.floor(rawDays))) : 14;

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ synced: true, days, reports: [] as GameProgressReport[] });
  }

  try {
    await ensureAppSchema();
    const userIds = getSessionUserIds(session);
    const rows = await sql`
      SELECT daily_completions, discovered_count, chapters_completed, updated_at
      FROM eu_player_progress
      WHERE user_id = ANY(${userIds})
      ORDER BY updated_at DESC
      LIMIT 1
    `;

    const row = rows[0];
    if (!row || !row.daily_completions || typeof row.daily_completions !== "object") {
      return NextResponse.json({ synced: true, days, reports: [] as GameProgressReport[] });
    }

    const cutoff = new Date();
    cutoff.setUTCDate(cutoff.getUTCDate() - days);
    const cutoffIso = cutoff.toISOString().slice(0, 10);

    const completions = row.daily_completions as Record<string, DailyRunResult>;
    const reports: GameProgressReport[] = Object.values(completions)
      .filter((entry) => entry && typeof entry.dateKey === "string" && entry.dateKey >= cutoffIso)
      .map((entry): GameProgressReport => ({
        date: entry.dateKey,
        status: "solved",
        summaryNote: `Crafted daily special in ${entry.moves} moves`,
        metrics: {
          score: entry.score,
          moves: entry.moves,
          solveSeconds: entry.seconds,
        },
        updatedAt: entry.completedAt || new Date().toISOString(),
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    return NextResponse.json({
      synced: true,
      days,
      reports,
    });
  } catch {
    return NextResponse.json({ synced: false, days, reports: [] as GameProgressReport[] });
  }
}
