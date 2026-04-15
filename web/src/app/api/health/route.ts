import { fetchBackendHealth } from "@/lib/backend";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await fetchBackendHealth();
  return Response.json(health);
}
