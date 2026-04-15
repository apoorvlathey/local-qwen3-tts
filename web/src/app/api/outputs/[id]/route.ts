import { NextRequest } from "next/server";

import {
  deleteOutput,
  getOutput,
  isInvalidOutputId,
  isOutputNotFound,
} from "@/lib/outputs";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const meta = await getOutput(id);
    return Response.json({ output: meta });
  } catch (err) {
    if (isInvalidOutputId(err)) return Response.json({ error: err.message }, { status: 400 });
    if (isOutputNotFound(err)) return Response.json({ error: "not found" }, { status: 404 });
    throw err;
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    await deleteOutput(id);
    return new Response(null, { status: 204 });
  } catch (err) {
    if (isInvalidOutputId(err)) return Response.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
