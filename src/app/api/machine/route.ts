import { readMachineUsage } from "@/lib/machine-usage";
import { authorizeApiRequest } from "@/lib/security";

export const runtime = "nodejs";
// Medida do instante: guardar em cache devolveria o uso de alguns minutos atrás.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await authorizeApiRequest(request))) return Response.json({ error: "Não autorizado." }, { status: 401 });
  try {
    return Response.json(await readMachineUsage(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao ler o uso da máquina", error);
    return Response.json({ error: "Não foi possível ler o uso da máquina." }, { status: 503 });
  }
}
