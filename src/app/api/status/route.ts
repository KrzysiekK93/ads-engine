import { NextResponse } from "next/server";
import { MODEL } from "@/lib/claude";
import { claudeEnabled, elevenLabsEnabled } from "@/lib/config";

export async function GET() {
  return NextResponse.json({ claude: claudeEnabled(), elevenlabs: elevenLabsEnabled(), model: MODEL });
}
