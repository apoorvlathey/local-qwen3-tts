import { NextRequest } from "next/server";
import { convertToWav } from "@/lib/ffmpeg";
import {
  createVoice,
  isInvalidId,
  listVoices,
} from "@/lib/voices";

export const dynamic = "force-dynamic";

export async function GET() {
  const voices = await listVoices();
  return Response.json({ voices });
}

export async function POST(request: NextRequest) {
  const form = await request.formData();

  const name = String(form.get("name") ?? "").trim();
  const emoji = String(form.get("emoji") ?? "🎙️");
  const color = String(form.get("color") ?? "#f59e0b");
  const language = String(form.get("language") ?? "English");
  const transcript = String(form.get("transcript") ?? "").trim();
  const scriptId = String(form.get("scriptId") ?? "") || undefined;
  const refSecondsRaw = Number(form.get("refSeconds") ?? 0);
  const ref = form.get("ref");

  if (!name) return Response.json({ error: "name is required" }, { status: 400 });
  if (!transcript) return Response.json({ error: "transcript is required" }, { status: 400 });
  if (!(ref instanceof File)) return Response.json({ error: "ref wav is required" }, { status: 400 });

  const rawBytes = Buffer.from(await ref.arrayBuffer());

  if (rawBytes.length < 1000) {
    return Response.json({ error: "recording is empty or too short" }, { status: 400 });
  }

  let refWavBytes: Buffer;
  try {
    // Normalise every input through ffmpeg → 22050 Hz mono 16-bit PCM WAV.
    refWavBytes = await convertToWav(rawBytes);
  } catch (err) {
    return Response.json(
      { error: `audio conversion failed: ${(err as Error).message}` },
      { status: 400 },
    );
  }

  try {
    const voice = await createVoice({
      name,
      emoji,
      color,
      language,
      transcript,
      refWavBytes,
      refSeconds: Number.isFinite(refSecondsRaw) ? refSecondsRaw : 0,
      scriptId,
    });
    return Response.json({ voice }, { status: 201 });
  } catch (err) {
    if (isInvalidId(err)) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
