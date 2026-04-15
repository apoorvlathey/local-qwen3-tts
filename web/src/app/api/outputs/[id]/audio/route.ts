import { NextRequest } from "next/server";

import { isInvalidOutputId, isOutputNotFound, readOutputWav } from "@/lib/outputs";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const bytes = await readOutputWav(id);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename="${id}.wav"`,
      },
    });
  } catch (err) {
    if (isInvalidOutputId(err)) return Response.json({ error: err.message }, { status: 400 });
    if (isOutputNotFound(err)) return Response.json({ error: "not found" }, { status: 404 });
    throw err;
  }
}
