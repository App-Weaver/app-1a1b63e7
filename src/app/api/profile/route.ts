import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureAppSchema, sanitizeServerDisplayName } from "@/lib/db-schema";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null, displayName: null });
  }

  const fallbackName = sanitizeServerDisplayName(session.user.name) || "Night Chef";
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      authenticated: true,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
      displayName: fallbackName,
    });
  }

  try {
    await ensureAppSchema();
    const userIds = getSessionUserIds(session);
    const rows = await sql`
      SELECT display_name
      FROM eu_player_profiles
      WHERE user_id = ANY(${userIds})
      ORDER BY updated_at DESC
      LIMIT 1
    `;
    const stored = rows[0]?.display_name;
    const displayName =
      typeof stored === "string" && stored.trim() ? stored.trim() : fallbackName;

    return NextResponse.json({
      authenticated: true,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
      displayName,
    });
  } catch {
    return NextResponse.json({
      authenticated: true,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
      displayName: fallbackName,
    });
  }
}

export async function PUT(request: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { displayName?: unknown } | null;
  const displayName = sanitizeServerDisplayName(body?.displayName);
  if (displayName.length < 1 || displayName.length > 24) {
    return NextResponse.json(
      { error: "Display name must be between 1 and 24 characters." },
      { status: 400 },
    );
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, displayName, configured: false });
  }

  try {
    await ensureAppSchema();
    const userIds = getSessionUserIds(session);

    await sql`
      INSERT INTO eu_player_profiles (user_id, display_name, updated_at)
      VALUES (${session.user.id}, ${displayName}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        updated_at = NOW()
    `;

    // Reflect updated display name across all leaderboard entries for this user
    await sql`
      UPDATE eu_leaderboard_entries
      SET display_name = ${displayName}, updated_at = NOW()
      WHERE user_id = ANY(${userIds})
    `;

    return NextResponse.json({ saved: true, displayName, configured: true });
  } catch {
    return NextResponse.json({ error: "Could not save display name." }, { status: 500 });
  }
}
