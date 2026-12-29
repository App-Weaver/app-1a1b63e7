import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureAppSchema, sanitizeServerDisplayName } from "@/lib/db-schema";
import { isValidClientDateKey } from "@/lib/game/daily";
import { TOTAL_ITEMS } from "@/lib/game/recipes";

export interface LeaderboardRow {
  rank: number;
  playerKey: string;
  displayName: string;
  score: number;
  moves: number;
  seconds: number;
  discoveredCount: number;
  chaptersCompleted: number;
  isCurrentPlayer: boolean;
}

export async function GET(request: NextRequest) {
  const board = request.nextUrl.searchParams.get("board") === "daily" ? "daily" : "all_time";
  const requestedDate = request.nextUrl.searchParams.get("date") ?? "";
  const guestId = (request.nextUrl.searchParams.get("guestId") ?? "").trim().slice(0, 64);

  if (board === "daily" && !isValidClientDateKey(requestedDate)) {
    return NextResponse.json({ error: "Invalid local date key." }, { status: 400 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      configured: false,
      board,
      dateKey: board === "daily" ? requestedDate : "all-time",
      entries: [] as LeaderboardRow[],
    });
  }

  try {
    await ensureAppSchema();
    const session = await getServerSession();
    const currentKeys = new Set<string>();
    if (session) {
      for (const uid of getSessionUserIds(session)) {
        currentKeys.add(`user:${uid}`);
      }
    }
    if (guestId) {
      currentKeys.add(`guest:${guestId}`);
    }

    const dateKey = board === "daily" ? requestedDate : "all-time";
    const rows =
      board === "daily"
        ? await sql`
            SELECT
              e.player_key,
              COALESCE(p.display_name, e.display_name) AS display_name,
              e.score,
              e.moves,
              e.seconds,
              e.discovered_count,
              e.chapters_completed
            FROM eu_leaderboard_entries e
            LEFT JOIN eu_player_profiles p ON p.user_id = e.user_id
            WHERE e.board_type = 'daily' AND e.date_key = ${dateKey}
            ORDER BY e.score DESC, e.moves ASC, e.seconds ASC, e.updated_at ASC
            LIMIT 30
          `
        : await sql`
            SELECT
              e.player_key,
              COALESCE(p.display_name, e.display_name) AS display_name,
              e.score,
              e.moves,
              e.seconds,
              e.discovered_count,
              e.chapters_completed
            FROM eu_leaderboard_entries e
            LEFT JOIN eu_player_profiles p ON p.user_id = e.user_id
            WHERE e.board_type = 'all_time' AND e.date_key = 'all-time'
            ORDER BY e.discovered_count DESC, e.chapters_completed DESC, e.score DESC, e.updated_at ASC
            LIMIT 30
          `;

    const entries: LeaderboardRow[] = rows.map((row, idx) => ({
      rank: idx + 1,
      playerKey: String(row.player_key),
      displayName: String(row.display_name),
      score: Number(row.score) || 0,
      moves: Number(row.moves) || 0,
      seconds: Number(row.seconds) || 0,
      discoveredCount: Number(row.discovered_count) || 0,
      chaptersCompleted: Number(row.chapters_completed) || 0,
      isCurrentPlayer: currentKeys.has(String(row.player_key)),
    }));

    return NextResponse.json({
      configured: true,
      board,
      dateKey,
      entries,
    });
  } catch {
    return NextResponse.json({ error: "Could not load leaderboard." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, configured: false });
  }

  try {
    await ensureAppSchema();
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const boardType = body.boardType === "daily" ? "daily" : "all_time";
    const dateKey = boardType === "daily" ? String(body.dateKey ?? "") : "all-time";
    if (boardType === "daily" && !isValidClientDateKey(dateKey)) {
      return NextResponse.json({ error: "Invalid local date key." }, { status: 400 });
    }

    const session = await getServerSession();
    const rawGuestId = typeof body.guestId === "string" ? body.guestId.trim().slice(0, 64) : "";
    const playerKey = session ? `user:${session.user.id}` : rawGuestId ? `guest:${rawGuestId}` : "";
    if (!playerKey) {
      return NextResponse.json({ error: "Missing player identity." }, { status: 400 });
    }

    let displayName = sanitizeServerDisplayName(body.displayName);
    if (session && !displayName) {
      const userIds = getSessionUserIds(session);
      const profileRows = await sql`
        SELECT display_name FROM eu_player_profiles
        WHERE user_id = ANY(${userIds})
        ORDER BY updated_at DESC LIMIT 1
      `;
      displayName =
        sanitizeServerDisplayName(profileRows[0]?.display_name) ||
        sanitizeServerDisplayName(session.user.name) ||
        "Night Chef";
    }
    if (!displayName) {
      return NextResponse.json(
        { error: "Please enter a display name (1–24 characters)." },
        { status: 400 },
      );
    }

    const score = Math.max(0, Math.min(100000, Math.floor(Number(body.score) || 0)));
    const moves = Math.max(0, Math.min(999, Math.floor(Number(body.moves) || 0)));
    const seconds = Math.max(0, Math.min(86400, Math.floor(Number(body.seconds) || 0)));
    const discoveredCount = Math.max(
      0,
      Math.min(TOTAL_ITEMS, Math.floor(Number(body.discoveredCount) || 0)),
    );
    const chaptersCompleted = Math.max(
      0,
      Math.min(4, Math.floor(Number(body.chaptersCompleted) || 0)),
    );

    if (session) {
      await sql`
        INSERT INTO eu_player_profiles (user_id, display_name, updated_at)
        VALUES (${session.user.id}, ${displayName}, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          updated_at = NOW()
      `;
    }

    await sql`
      INSERT INTO eu_leaderboard_entries (
        board_type,
        date_key,
        player_key,
        user_id,
        display_name,
        score,
        moves,
        seconds,
        discovered_count,
        chapters_completed,
        updated_at
      )
      VALUES (
        ${boardType},
        ${dateKey},
        ${playerKey},
        ${session ? session.user.id : null},
        ${displayName},
        ${score},
        ${moves},
        ${seconds},
        ${discoveredCount},
        ${chaptersCompleted},
        NOW()
      )
      ON CONFLICT (board_type, date_key, player_key) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        user_id = COALESCE(EXCLUDED.user_id, eu_leaderboard_entries.user_id),
        score = GREATEST(eu_leaderboard_entries.score, EXCLUDED.score),
        moves = CASE
          WHEN EXCLUDED.score >= eu_leaderboard_entries.score THEN EXCLUDED.moves
          ELSE eu_leaderboard_entries.moves
        END,
        seconds = CASE
          WHEN EXCLUDED.score >= eu_leaderboard_entries.score THEN EXCLUDED.seconds
          ELSE eu_leaderboard_entries.seconds
        END,
        discovered_count = GREATEST(eu_leaderboard_entries.discovered_count, EXCLUDED.discovered_count),
        chapters_completed = GREATEST(eu_leaderboard_entries.chapters_completed, EXCLUDED.chapters_completed),
        updated_at = NOW()
    `;

    return NextResponse.json({ saved: true, configured: true, displayName });
  } catch {
    return NextResponse.json({ error: "Could not submit leaderboard score." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, configured: false });
  }

  try {
    await ensureAppSchema();
    const body = (await request.json().catch(() => null)) as {
      guestId?: unknown;
      displayName?: unknown;
    } | null;

    const displayName = sanitizeServerDisplayName(body?.displayName);
    if (!displayName) {
      return NextResponse.json(
        { error: "Display name must be 1–24 characters." },
        { status: 400 },
      );
    }

    const session = await getServerSession();
    if (session) {
      const userIds = getSessionUserIds(session);
      await sql`
        INSERT INTO eu_player_profiles (user_id, display_name, updated_at)
        VALUES (${session.user.id}, ${displayName}, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          updated_at = NOW()
      `;
      await sql`
        UPDATE eu_leaderboard_entries
        SET display_name = ${displayName}, updated_at = NOW()
        WHERE user_id = ANY(${userIds})
      `;
      return NextResponse.json({ saved: true, displayName });
    }

    const guestId = typeof body?.guestId === "string" ? body.guestId.trim().slice(0, 64) : "";
    if (!guestId) {
      return NextResponse.json({ error: "Missing guest identity." }, { status: 400 });
    }

    await sql`
      UPDATE eu_leaderboard_entries
      SET display_name = ${displayName}, updated_at = NOW()
      WHERE player_key = ${`guest:${guestId}`}
    `;

    return NextResponse.json({ saved: true, displayName });
  } catch {
    return NextResponse.json({ error: "Could not update display name." }, { status: 500 });
  }
}
