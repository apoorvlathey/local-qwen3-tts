import { NextRequest } from "next/server";

import { BACKEND_URL } from "@/lib/backend";
import { voiceRefPath } from "@/lib/paths";
import {
  nextOutputId,
  saveOutput,
  type OutputMeta,
} from "@/lib/outputs";
import { getVoice, isInvalidId, isVoiceNotFound } from "@/lib/voices";

export const dynamic = "force-dynamic";

type Body = {
  voiceId?: string;
  text?: string;
  language?: string;
};

export async function POST(request: NextRequest) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "invalid json body" }, { status: 400 });
  }

  const voiceId = (body.voiceId ?? "").trim();
  const text = (body.text ?? "").trim();
  const language = (body.language ?? "").trim();

  if (!voiceId) return Response.json({ error: "voiceId required" }, { status: 400 });
  if (!text) return Response.json({ error: "text required" }, { status: 400 });
  if (text.length > 1800) {
    return Response.json({ error: "text too long (max 1800 chars)" }, { status: 400 });
  }

  let voice;
  try {
    voice = await getVoice(voiceId);
  } catch (err) {
    if (isInvalidId(err)) return Response.json({ error: err.message }, { status: 400 });
    if (isVoiceNotFound(err)) return Response.json({ error: "voice not found" }, { status: 404 });
    throw err;
  }

  const upstream = await fetch(`${BACKEND_URL}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ref_audio_path: voiceRefPath(voice.id),
      ref_text: voice.transcript,
      text,
      language: language || voice.language || "English",
    }),
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });

  if (!upstream.ok) {
    const txt = await upstream.text().catch(() => "");
    return Response.json(
      { error: `backend returned ${upstream.status}: ${txt.slice(0, 300)}` },
      { status: 502 },
    );
  }

  const generationSeconds = Number(upstream.headers.get("X-Generation-Seconds") ?? 0);
  const durationSeconds = Number(upstream.headers.get("X-Duration-Seconds") ?? 0);
  const wav = Buffer.from(await upstream.arrayBuffer());

  const id = nextOutputId(voice.id);
  const meta: OutputMeta = {
    id,
    voiceId: voice.id,
    voiceName: voice.name,
    voiceEmoji: voice.emoji,
    voiceColor: voice.color,
    text,
    language: language || voice.language || "English",
    durationSeconds,
    generationSeconds,
    createdAt: new Date().toISOString(),
  };

  await saveOutput(meta, wav);

  return Response.json({ output: meta });
}
