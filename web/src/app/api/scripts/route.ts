import { RECORDING_SCRIPTS } from "@/lib/scripts";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ scripts: RECORDING_SCRIPTS });
}
