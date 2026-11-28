import { NextResponse } from "next/server";
import { resolveAccess } from "@/lib/guard";
import { modelLabel } from "@/lib/llm";

export async function GET(req: Request) {
  const access = resolveAccess(req);
  return NextResponse.json({
    llm: access.llm,
    model: access.llm ? modelLabel() : "demo fixtures",
    elevenlabs: access.elevenlabs,
    locked: access.locked,
  });
}
