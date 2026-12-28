import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getMobileSnapshot, isAuthorized } from "@/lib/mobile-snapshot";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  if (!process.env.LEET_REMINDER_TOKEN || !isAuthorized(request.headers.get("authorization"), process.env.LEET_REMINDER_TOKEN)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(getMobileSnapshot(db), { headers: { "Cache-Control": "no-store" } });
}
