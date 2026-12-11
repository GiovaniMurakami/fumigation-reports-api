/**
 * Backfill único dos índices de token (gsi3pk/gsi4pk) em usuários, relatórios e pacotes, e migração
 * dos links públicos legados (token em claro) para tokens derivados:
 *   - o hash antigo vai para `tokenHashLegado` (links já enviados continuam abrindo até a revogação);
 *   - o `token` em claro é removido; o link exibido/re-compartilhado passa a ser o derivado.
 *
 * Rodar LOGO APÓS o deploy da versão com GSI3/GSI4 (scripts/adicionarIndicesTokens.ts antes do deploy).
 * Até rodar, refresh tokens, links de redefinição e links públicos existentes não são encontrados.
 *
 * Uso:
 *   JWT_SECRET=... SHARE_TOKEN_SECRET=... npx tsx scripts/backfillIndicesTokens.ts
 *
 * Use os MESMOS JWT_SECRET/SHARE_TOKEN_SECRET da produção (a derivação dos links depende deles).
 * Sem nenhum dos dois, só os índices são preenchidos e os tokens em claro são mantidos.
 *
 * Variáveis opcionais:
 *   DYNAMODB_RELATORIOS_TABLE (default GalpexRelatorios)
 *   AWS_REGION (default us-east-1)
 *   BACKFILL_DRY_RUN=1  (só conta, não grava)
 */
import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { resolverTokenCompartilhamento, type EstadoCompartilhamento } from "../src/dominio/regras/compartilhamento";
import { tokenHash } from "../src/helpers/token";
import { indicesToken, type EntityTipo } from "../src/infra/dynamodb/repositorios/baseDynamoRepositorio";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";
const dryRun = process.env.BACKFILL_DRY_RUN === "1";
const podeDerivar = Boolean(process.env.SHARE_TOKEN_SECRET || process.env.JWT_SECRET);

const TIPOS: EntityTipo[] = ["usuario", "relatorio", "pacote_compartilhamento"];

const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
  marshallOptions: { removeUndefinedValues: true },
});

type Payload = Record<string, unknown> & EstadoCompartilhamento & { id?: string; updatedAt?: string };

/** Migra só links legados ativos cujo token em claro bate com o hash salvo. */
function migrarCompartilhamento(tipo: "relatorio" | "pacote", id: string, estado: EstadoCompartilhamento) {
  if (!estado.token || !podeDerivar) return null;
  const { token, ...semToken } = estado;
  const valido = Boolean(estado.ativo && estado.tokenHash && !estado.versao && tokenHash(token) === estado.tokenHash);
  if (!valido) return semToken;
  const { estado: novo } = resolverTokenCompartilhamento(tipo, id, estado);
  return { ...semToken, ...novo };
}

function migrarPayload(tipo: EntityTipo, payload: Payload): Payload {
  const id = String(payload.id || "");
  if (tipo === "relatorio" && payload.compartilhamento) {
    const migrado = migrarCompartilhamento("relatorio", id, payload.compartilhamento as EstadoCompartilhamento);
    return migrado ? { ...payload, compartilhamento: migrado } : payload;
  }
  if (tipo === "pacote_compartilhamento") {
    const migrado = migrarCompartilhamento("pacote", id, payload);
    if (!migrado) return payload;
    const { token: _token, ...resto } = payload;
    return { ...resto, ...migrado };
  }
  return payload;
}

async function main() {
  console.log(`Backfill de índices de token em ${tableName} (${region})${dryRun ? " [dry-run]" : ""}`);
  if (!podeDerivar) console.warn("JWT_SECRET/SHARE_TOKEN_SECRET ausentes: tokens em claro serão mantidos.");

  const contagem = { lidos: 0, atualizados: 0, linksMigrados: 0, conflitos: 0 };
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const pagina = await db.send(new ScanCommand({
      TableName: tableName,
      FilterExpression: "entityType IN (:u, :r, :p)",
      ExpressionAttributeValues: { ":u": TIPOS[0], ":r": TIPOS[1], ":p": TIPOS[2] },
      ExclusiveStartKey,
    }));
    ExclusiveStartKey = pagina.LastEvaluatedKey as Record<string, unknown> | undefined;

    for (const item of pagina.Items || []) {
      contagem.lidos += 1;
      const tipo = item.entityType as EntityTipo;
      const payload = item.payload as Payload | undefined;
      if (!payload) continue;

      const migrado = migrarPayload(tipo, payload);
      const indices = indicesToken(tipo, migrado);
      const payloadMudou = migrado !== payload;
      const indicesMudaram = item.gsi3pk !== indices.gsi3pk || item.gsi4pk !== indices.gsi4pk;
      if (!payloadMudou && !indicesMudaram) continue;
      if (payloadMudou) contagem.linksMigrados += 1;
      contagem.atualizados += 1;
      if (dryRun) continue;

      const sets = ["payload = :payload"];
      const removes: string[] = [];
      const valores: Record<string, unknown> = { ":payload": migrado };
      if (payload.updatedAt) valores[":versaoLida"] = payload.updatedAt;
      for (const atributo of ["gsi3pk", "gsi4pk"] as const) {
        if (indices[atributo]) {
          sets.push(`${atributo} = :${atributo}`);
          valores[`:${atributo}`] = indices[atributo];
        } else {
          removes.push(atributo);
        }
      }

      try {
        await db.send(new UpdateCommand({
          TableName: tableName,
          Key: { pk: item.pk, sk: item.sk },
          UpdateExpression: `SET ${sets.join(", ")}${removes.length ? ` REMOVE ${removes.join(", ")}` : ""}`,
          // Não sobrescreve itens alterados pela API durante o backfill (ela já grava os índices).
          ConditionExpression: payload.updatedAt ? "payload.updatedAt = :versaoLida" : "attribute_not_exists(payload.updatedAt)",
          ExpressionAttributeValues: valores,
        }));
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException)) throw error;
        contagem.conflitos += 1;
        console.warn(`  ${item.pk} ${item.sk} mudou durante o backfill; ignorado.`);
      }
    }
  } while (ExclusiveStartKey);

  console.log(contagem);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
