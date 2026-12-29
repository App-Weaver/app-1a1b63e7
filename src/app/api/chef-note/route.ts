import { NextRequest, NextResponse } from "next/server";
import { runAppAi } from "@/lib/app-ai";
import { ITEM_BY_ID } from "@/lib/game/recipes";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { itemId?: unknown } | null;
  const itemId = typeof body?.itemId === "string" ? body.itemId.trim() : "";
  const item = ITEM_BY_ID[itemId];

  if (!item) {
    return NextResponse.json(
      { ok: false, code: "invalid_item", message: "Choose a discovered dish first." },
      { status: 400 },
    );
  }

  const result = await runAppAi({
    operation: "rewrite",
    input: `Dish: ${item.name}. Base description: ${item.description}`,
    instructions:
      "Write one short, atmospheric 1-sentence late-night street food chef's tasting note (under 24 words) for this dish. Plain text only.",
    maxOutputTokens: 80,
    idempotencyKey: `chef-note:${item.id}`,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    note: result.output.trim(),
  });
}
