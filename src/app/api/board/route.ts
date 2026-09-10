import { snapshot } from "@/server/store";

export async function GET() {
  return Response.json(snapshot());
}
