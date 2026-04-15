import { listOutputs } from "@/lib/outputs";

export const dynamic = "force-dynamic";

export async function GET() {
  const outputs = await listOutputs();
  return Response.json({ outputs });
}
