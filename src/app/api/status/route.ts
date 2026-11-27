import { NextResponse } from "next/server";
import { elevenLabsEnabled, llmEnabled } from "@/lib/config";
import { modelLabel } from "@/lib/llm";

export async function GET() {
  return NextResponse.json({ llm: llmEnabled(), model: modelLabel(), elevenlabs: elevenLabsEnabled() });
}
