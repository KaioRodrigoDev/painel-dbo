"use client";

import { useState } from "react";

export function AccountApprovalButton({ accountId, onApproved, onError }: {
  accountId: number;
  onApproved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  async function approve() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(`/api/accounts/${accountId}/approve`, { method: "POST" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Não foi possível aprovar a conta.");
      onApproved(body.message);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Falha ao aprovar a conta.");
    } finally {
      setPending(false);
    }
  }
  return <button className="primaryButton compact" disabled={pending} onClick={() => void approve()}>
    {pending ? "Aprovando…" : "Aprovar acesso"}
  </button>;
}
