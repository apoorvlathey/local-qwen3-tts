import { NextRequest } from "next/server";

import { convertToWav } from "@/lib/ffmpeg";
import {
  deleteVoice,
  getVoice,
  isInvalidId,
  isVoiceNotFound,
  updateVoiceMeta,
  updateVoiceRecording,
} from "@/lib/voices";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const voice = await getVoice(id);
    return Response.json({ voice });
  } catch (err) {
    if (isInvalidId(err)) return Response.json({ error: err.message }, { status: 400 });
    if (isVoiceNotFound(err)) return Response.json({ error: "voice not found" }, { status: 404 });
    throw err;
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const form = await request.formData();
  const name = form.has("name") ? String(form.get("name") ?? "").trim() : undefined;
  const language = form.has("language") ? String(form.get("language") ?? "").trim() || undefined : undefined;
  const ref = form.get("ref");

  // Meta-only update (e.g. renaming without re-recording).
  if (!(ref instanceof File)) {
    if (name !== undefined && !name) {
      return Response.json({ error: "name cannot be empty" }, { status: 400 });
    }
    try {
      const voice = await updateVoiceMeta({ id, name, language });
      return Response.json({ voice });
    } catch (err) {
      if (isInvalidId(err)) return Response.json({ error: err.message }, { status: 400 });
      if (isVoiceNotFound(err)) return Response.json({ error: "voice not found" }, { status: 404 });
      throw err;
    }
  }

  const transcript = String(form.get("transcript") ?? "").trim();
  const scriptId = String(form.get("scriptId") ?? "") || undefined;
  const refSecondsRaw = Number(form.get("refSeconds") ?? 0);

  if (!transcript) return Response.json({ error: "transcript is required" }, { status: 400 });

  const rawBytes = Buffer.from(await ref.arrayBuffer());
  if (rawBytes.length < 1000) {
    return Response.json({ error: "recording is empty or too short" }, { status: 400 });
  }

  let refWavBytes: Buffer;
  try {
    refWavBytes = await convertToWav(rawBytes);
  } catch (err) {
    return Response.json(
      { error: `audio conversion failed: ${(err as Error).message}` },
      { status: 400 },
    );
  }

  try {
    const voice = await updateVoiceRecording({
      id,
      name,
      transcript,
      refWavBytes,
      refSeconds: Number.isFinite(refSecondsRaw) ? refSecondsRaw : 0,
      language,
      scriptId,
    });
    return Response.json({ voice });
  } catch (err) {
    if (isInvalidId(err)) return Response.json({ error: err.message }, { status: 400 });
    if (isVoiceNotFound(err)) return Response.json({ error: "voice not found" }, { status: 404 });
    throw err;
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    await deleteVoice(id);
    return new Response(null, { status: 204 });
  } catch (err) {
    if (isInvalidId(err)) return Response.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
