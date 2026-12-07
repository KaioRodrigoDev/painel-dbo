import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";

export class AccountApprovalError extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

/** Atomic and idempotent: approval never unbans a blocked account or changes Cash/GM. */
export async function approveAccount(pool: Pool, accountId: number) {
  if (!Number.isSafeInteger(accountId) || accountId < 1 || accountId > 0xffffffff) {
    throw new AccountApprovalError("Conta inválida.", 400);
  }
  const [change] = await pool.execute<ResultSetHeader>(
    "UPDATE accounts SET acc_status='active' WHERE id=? AND acc_status='pending'",
    [accountId],
  );
  const [rows] = await pool.execute<(RowDataPacket & { username: string; acc_status: string })[]>(
    "SELECT username,acc_status FROM accounts WHERE id=? LIMIT 1", [accountId],
  );
  if (!rows.length) throw new AccountApprovalError("Conta não encontrada.", 404);
  if (rows[0].acc_status !== "active") {
    throw new AccountApprovalError("Esta conta está bloqueada. A aprovação não remove bloqueios.");
  }
  return { accountId, username: rows[0].username, changed: change.affectedRows === 1 };
}
