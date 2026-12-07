import "server-only";

import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

type CharacterAuditEntry = {
  administrator: string;
  action: "character.update.requested";
  characterId: number;
  characterName: string;
  previous: Record<string, number>;
  next: Record<string, number>;
};

type ServerAuditEntry = {
  administrator: string;
  action:
    | "servers.start"
    | "servers.stop"
    | "servers.restart"
    | "servers.start_all"
    | "servers.stop_all"
    | "servers.selection_updated";
  target: string;
  details?: Record<string, unknown>;
};

type ItemAuditEntry = {
  administrator: string;
  action: "items.draft_create";
  target: string;
};

type SkillAuditEntry = {
  administrator: string;
  action: "skills.draft_create" | "skills.draft_edit" | "skills.draft_discard" | "skills.rdf_publish" | "skills.layout_publish" | "skills.batch_apply" | "skills.batch_export";
  target: string;
  details?: Record<string, unknown>;
};

type MailPackageAuditEntry = {
  administrator: string;
  action: "mail.package_create" | "mail.package_update" | "mail.package_delete";
  target: string;
};

type MobSkillAuditEntry = {
  administrator: string;
  action: "mobskills.draft_edit" | "mobskills.draft_discard" | "mobskills.rdf_publish";
  target: string;
  details?: Record<string, unknown>;
};

type RecipeAuditEntry = {
  administrator: string;
  action: "recipes.draft_create" | "recipes.draft_edit" | "recipes.draft_discard" | "recipes.rdf_publish";
  target: string;
  details?: Record<string, unknown>;
};

type DropAuditEntry = {
  administrator: string;
  action: "drops.draft_edit" | "drops.draft_discard" | "drops.rdf_publish";
  target: string;
  details?: Record<string, unknown>;
};

type BattlePassAuditEntry = {
  administrator: string;
  action: "battlepass.season_create" | "battlepass.season_update" | "battlepass.season_clone" | "battlepass.season_delete"
    | "battlepass.season_activate" | "battlepass.season_deactivate" | "battlepass.mission_save" | "battlepass.mission_delete"
    | "battlepass.reward_save" | "battlepass.reward_delete";
  target: string;
  details?: Record<string, unknown>;
};

type ProfessionAuditEntry = {
  administrator: string;
  action: "professions.recipe_update" | "professions.catalog_save" | "professions.catalog_apply";
  target: string;
  details?: Record<string, unknown>;
};

type AccountApprovalAuditEntry = {
  administrator: string;
  action: "accounts.approve";
  target: string;
  details: Record<string, unknown>;
};

type AuditEntry = AccountApprovalAuditEntry | ProfessionAuditEntry | BattlePassAuditEntry | CharacterAuditEntry |ServerAuditEntry | ItemAuditEntry | SkillAuditEntry | MailPackageAuditEntry | DropAuditEntry | MobSkillAuditEntry | RecipeAuditEntry;

export async function writeAuditLog(entry: AuditEntry) {
  const auditDirectory = path.join(process.cwd(), "data");
  await mkdir(auditDirectory, { recursive: true });
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...entry,
  });
  await appendFile(path.join(auditDirectory, "admin-audit.jsonl"), `${line}\n`, "utf8");
}
