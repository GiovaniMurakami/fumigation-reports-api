/**
 * Grava role/status explícitos em usuários legados que não têm esses campos.
 *
 * A API passou a tratar ausência de role/status como o menor privilégio (leitor pendente). Este script
 * preserva o comportamento efetivo anterior (admin / ativo) para ninguém perder o acesso.
 * Rodar ANTES do deploy.
 *
 * Uso:
 *   npx tsx scripts/migrarRoleStatusUsuarios.ts
 *
 * Variáveis opcionais:
 *   DYNAMODB_RELATORIOS_TABLE (default GalpexRelatorios)
 *   AWS_REGION (default us-east-1)
 *   MIGRACAO_DRY_RUN=1  (só lista, não grava)
 */
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";
const dryRun = process.env.MIGRACAO_DRY_RUN === "1";

/** Valores que a versão anterior assumia quando o campo faltava. */
const ROLE_LEGADO = "admin";
const STATUS_LEGADO = "ativo";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
  marshallOptions: { removeUndefinedValues: true },
});

async function main() {
  console.log(`Migração de role/status em ${tableName} (${region})${dryRun ? " [dry-run]" : ""}`);
  let migrados = 0;
  let lidos = 0;
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const pagina = await db.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk",
      ExpressionAttributeValues: { ":pk": "ENTITY#usuario" },
      ExclusiveStartKey,
    }));
    ExclusiveStartKey = pagina.LastEvaluatedKey as Record<string, unknown> | undefined;

    for (const item of pagina.Items || []) {
      lidos += 1;
      const payload = (item.payload || {}) as Record<string, unknown>;
      const role = String(payload.role || "").trim();
      const status = String(payload.status || "").trim();
      if (role && status) continue;

      const novo = { role: role || ROLE_LEGADO, status: status || STATUS_LEGADO };
      console.log(`  ${payload.email || item.sk}: role=${role || "(vazio)"}→${novo.role} status=${status || "(vazio)"}→${novo.status}`);
      migrados += 1;
      if (dryRun) continue;

      await db.send(new UpdateCommand({
        TableName: tableName,
        Key: { pk: item.pk, sk: item.sk },
        UpdateExpression: "SET payload.#role = :role, payload.#status = :status",
        ExpressionAttributeNames: { "#role": "role", "#status": "status" },
        ExpressionAttributeValues: { ":role": novo.role, ":status": novo.status },
      }));
    }
  } while (ExclusiveStartKey);

  console.log({ lidos, migrados });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
