import { authorizeApiRequest } from "@/lib/security";
import { getAdminSession } from "@/lib/session";
import { getAccountPool } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { approveAccount, AccountApprovalError } from "@/lib/account-approval";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await authorizeApiRequest(request, true))) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "Sessão expirada." }, { status: 401 });
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ error: "Conta inválida." }, { status: 400 });
  try {
    const result = await approveAccount(getAccountPool(), Number(id));
    if (result.changed) {
      await writeAuditLog({
        administrator: session.username, action: "accounts.approve", target: id,
        details: { username: result.username, previous: "pending", next: "active" },
      }).catch((error) => console.error("Conta aprovada, mas a auditoria em arquivo falhou", error));
    }
    return Response.json({ ...result, message: `Acesso de ${result.username} aprovado. Já pode entrar no beta.` });
  } catch (error) {
    if (error instanceof AccountApprovalError) return Response.json({ error: error.message }, { status: error.status });
    console.error("Falha ao aprovar conta", error);
    return Response.json({ error: "Não foi possível aprovar a conta agora." }, { status: 503 });
  }
}
