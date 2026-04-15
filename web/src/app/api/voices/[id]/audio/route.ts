import { promises as fs } from "node:fs";
import { NextRequest } from "next/server";
import { voiceRefPath } from "@/lib/paths";
import { assertValidId, InvalidVoiceIdError } from "@/lib/voices";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    assertValidId(id);
  } catch (err) {
    if (err instanceof InvalidVoiceIdError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  try {
    const bytes = await fs.readFile(voiceRefPath(id));
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return Response.json({ error: "voice not found" }, { status: 404 });
    }
    throw err;
  }
}
