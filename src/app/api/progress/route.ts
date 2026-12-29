import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureAppSchema } from "@/lib/db-schema";
import { evaluateChapters } from "@/lib/game/chapters";
import { BASE_ITEM_IDS, ITEM_BY_ID } from "@/lib/game/recipes";
import type { CombinationAttempt, DailyRunResult, PlayerProgressState } from "@/lib/game/storage";

function normalizeProgressInput(body: unknown): PlayerProgressState {
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const discoveredSet = new Set<string>(BASE_ITEM_IDS);
  if (Array.isArray(data.discoveredIds)) {
    for (const id of data.discoveredIds) {
      if (typeof id === "string" && ITEM_BY_ID[id]) {
        discoveredSet.add(id);
      }
    }
  }

  const attempts: CombinationAttempt[] = [];
  if (Array.isArray(data.attempts)) {
    for (const raw of data.attempts.slice(0, 500)) {
      if (!raw || typeof raw !== "object") continue;
      const r = raw as Record<string, unknown>;
      if (
        typeof r.pairKey === "string" &&
        typeof r.itemA === "string" &&
        typeof r.itemB === "string"
      ) {
        attempts.push({
          pairKey: r.pairKey.slice(0, 80),
          itemA: r.itemA.slice(0, 40),
          itemB: r.itemB.slice(0, 40),
          resultId: typeof r.resultId === "string" && ITEM_BY_ID[r.resultId] ? r.resultId : null,
          timestamp: typeof r.timestamp === "number" ? r.timestamp : Date.now(),
        });
      }
    }
  }

  const dailyCompletions: Record<string, DailyRunResult> = {};
  if (data.dailyCompletions && typeof data.dailyCompletions === "object") {
    for (const [key, val] of Object.entries(data.dailyCompletions as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== "object") continue;
      const v = val as Record<string, unknown>;
      if (
        typeof v.targetItemId === "string" &&
        typeof v.moves === "number" &&
        typeof v.seconds === "number" &&
        typeof v.score === "number"
      ) {
        dailyCompletions[key] = {
          dateKey: key,
          targetItemId: v.targetItemId,
          moves: Math.max(1, Math.min(999, Math.floor(v.moves))),
          seconds: Math.max(1, Math.min(86400, Math.floor(v.seconds))),
          score: Math.max(0, Math.min(50000, Math.floor(v.score))),
          completedAt: typeof v.completedAt === "string" ? v.completedAt : new Date().toISOString(),
        };
      }
    }
  }

  return {
    discoveredIds: Array.from(discoveredSet),
    attempts,
    hintsUsed:
      typeof data.hintsUsed === "number" && Number.isFinite(data.hintsUsed)
        ? Math.max(0, Math.min(100000, Math.floor(data.hintsUsed)))
        : 0,
    dailyCompletions,
    updatedAt: new Date().toISOString(),
  };
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, progress: null }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ authenticated: true, configured: false, progress: null });
  }

  try {
    await ensureAppSchema();
    const userIds = getSessionUserIds(session);
    const rows = await sql`
      SELECT discovered_ids, attempts, hints_used, daily_completions, updated_at
      FROM eu_player_progress
      WHERE user_id = ANY(${userIds})
      ORDER BY discovered_count DESC, updated_at DESC
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) {
      return NextResponse.json({ authenticated: true, configured: true, progress: null });
    }

    const progress: PlayerProgressState = {
      discoveredIds: Array.isArray(row.discovered_ids)
        ? (row.discovered_ids as string[])
        : [...BASE_ITEM_IDS],
      attempts: Array.isArray(row.attempts) ? (row.attempts as CombinationAttempt[]) : [],
      hintsUsed: typeof row.hints_used === "number" ? row.hints_used : 0,
      dailyCompletions:
        row.daily_completions && typeof row.daily_completions === "object"
          ? (row.daily_completions as Record<string, DailyRunResult>)
          : {},
      updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : new Date().toISOString(),
    };

    return NextResponse.json({ authenticated: true, configured: true, progress });
  } catch {
    return NextResponse.json({ error: "Could not load progress." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, configured: false });
  }

  try {
    await ensureAppSchema();
    const body = await request.json().catch(() => null);
    const progress = normalizeProgressInput(body);
    const discoveredSet = new Set(progress.discoveredIds);
    const chaptersCompleted = evaluateChapters(discoveredSet).filter((c) => c.completed).length;

    await sql`
      INSERT INTO eu_player_progress (
        user_id,
        discovered_ids,
        attempts,
        hints_used,
        daily_completions,
        discovered_count,
        chapters_completed,
        updated_at
      )
      VALUES (
        ${session.user.id},
        ${JSON.stringify(progress.discoveredIds)}::jsonb,
        ${JSON.stringify(progress.attempts)}::jsonb,
        ${progress.hintsUsed},
        ${JSON.stringify(progress.dailyCompletions)}::jsonb,
        ${progress.discoveredIds.length},
        ${chaptersCompleted},
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        discovered_ids = EXCLUDED.discovered_ids,
        attempts = EXCLUDED.attempts,
        hints_used = EXCLUDED.hints_used,
        daily_completions = EXCLUDED.daily_completions,
        discovered_count = EXCLUDED.discovered_count,
        chapters_completed = EXCLUDED.chapters_completed,
        updated_at = NOW()
    `;

    return NextResponse.json({ saved: true, configured: true, progress });
  } catch {
    return NextResponse.json({ error: "Could not save progress." }, { status: 500 });
  }
}
