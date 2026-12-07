/**
 * Backup / migração inicial: MongoDB (fumigacao_*) → DynamoDB GalpexRelatorios.
 *
 * Uso:
 *   MONGODB_URI=... MONGODB_DB_NAME=galpex npx tsx scripts/backupMongoParaDynamo.ts
 *
 * Variáveis opcionais:
 *   DYNAMODB_RELATORIOS_TABLE (default GalpexRelatorios)
 *   AWS_REGION (default us-east-1)
 *   BACKUP_DRY_RUN=1  (só conta / valida, não grava)
 */
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { BatchWriteCommand, DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import mongoose from "mongoose";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";
const dryRun = process.env.BACKUP_DRY_RUN === "1";
const backedUpAt = new Date().toISOString();

type EntityTipo =
  | "usuario"
  | "empresa"
  | "cliente"
  | "funcionario"
  | "cadastro_global"
  | "os_counter"
  | "relatorio";

const COLLECTIONS: Array<{ collection: string; tipo: EntityTipo }> = [
  { collection: "fumigacao_usuarios", tipo: "usuario" },
  { collection: "fumigacao_empresas", tipo: "empresa" },
  { collection: "fumigacao_clientes", tipo: "cliente" },
  { collection: "fumigacao_funcionarios", tipo: "funcionario" },
  { collection: "fumigacao_cadastros_globais", tipo: "cadastro_global" },
  { collection: "fumigacao_os_counters", tipo: "os_counter" },
  { collection: "fumigacao_relatorios", tipo: "relatorio" },
];

function toPlain(value: unknown): unknown {
  if (value == null) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && value !== null && "_bsontype" in (value as object)) {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toPlain(v);
    }
    return out;
  }
  return value;
}

function businessId(tipo: EntityTipo, doc: Record<string, unknown>): string {
  if (tipo === "os_counter") {
    return String(doc.dataKey || doc.id || doc._id);
  }
  return String(doc.id || doc._id);
}

function timestampOf(doc: Record<string, unknown>): string {
  const raw = doc.updatedAt || doc.createdAt || doc.dataTratamento || backedUpAt;
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "string" && raw) return new Date(raw).toISOString();
  return backedUpAt;
}

function buildItem(tipo: EntityTipo, collection: string, doc: Record<string, unknown>) {
  const id = businessId(tipo, doc);
  const payload = toPlain({ ...doc, _id: String(doc._id) }) as Record<string, unknown>;
  const ts = timestampOf(doc);

  const item: Record<string, unknown> = {
    pk: `ENTITY#${tipo}`,
    sk: `ID#${id}`,
    entityType: tipo,
    collection,
    id,
    mongoId: String(doc._id),
    payload,
    backedUpAt,
    gsi1pk: `TYPE#${tipo}`,
    gsi1sk: `TS#${ts}#ID#${id}`,
    source: "mongodb-backup",
  };

  if (tipo === "relatorio") {
    const empresa = String(doc.empresa || "sem-empresa");
    const dataTratamento = doc.dataTratamento instanceof Date
      ? doc.dataTratamento.toISOString()
      : String(doc.dataTratamento || ts);
    item.gsi2pk = `EMPRESA#${empresa}`;
    item.gsi2sk = `TS#${dataTratamento}#ID#${id}`;
    item.empresa = empresa;
    item.tipoControle = String(doc.tipoControle || "");
    item.usuarioId = String(doc.usuarioId || "");
  }

  if (tipo === "usuario") {
    item.gsi2pk = `EMAIL#${String(doc.email || "").toLowerCase()}`;
    item.gsi2sk = `USER#${id}`;
  }

  return item;
}

async function batchWrite(docClient: DynamoDBDocumentClient, items: Record<string, unknown>[]) {
  for (let i = 0; i < items.length; i += 25) {
    const chunk = items.slice(i, i + 25);
    let pending = chunk.map((Item) => ({ PutRequest: { Item } }));

    let attempts = 0;
    while (pending.length && attempts < 8) {
      const result = await docClient.send(new BatchWriteCommand({
        RequestItems: { [tableName]: pending },
      }));
      pending = (result.UnprocessedItems?.[tableName] || []) as typeof pending;
      if (!pending.length) break;
      attempts += 1;
      await new Promise((r) => setTimeout(r, 150 * attempts));
    }
    if (pending.length) {
      throw new Error(`Falhou ao gravar ${pending.length} itens após retries.`);
    }
  }
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI é obrigatório.");
  }

  const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
    marshallOptions: { removeUndefinedValues: true },
  });

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.MONGODB_DB_NAME || "galpex",
  });
  const db = mongoose.connection.db;
  if (!db) throw new Error("Sem conexão MongoDB.");

  const summary: Record<string, number> = {};
  console.log(`Backup → ${tableName} (${region})${dryRun ? " [DRY RUN]" : ""}`);

  for (const { collection, tipo } of COLLECTIONS) {
    const items: Record<string, unknown>[] = [];
    const cursor = db.collection(collection).find({});
    for await (const raw of cursor) {
      items.push(buildItem(tipo, collection, raw as Record<string, unknown>));
    }
    summary[collection] = items.length;
    console.log(`  ${collection}: ${items.length}`);
    if (!dryRun && items.length) {
      await batchWrite(ddb, items);
    }
  }

  if (!dryRun) {
    await ddb.send(new PutCommand({
      TableName: tableName,
      Item: {
        pk: "BACKUP",
        sk: `RUN#${backedUpAt}`,
        entityType: "backup_run",
        backedUpAt,
        summary,
        source: "mongodb-backup",
        gsi1pk: "TYPE#backup_run",
        gsi1sk: `TS#${backedUpAt}`,
      },
    }));
  }

  console.log("Resumo:", summary);
  console.log(dryRun ? "Dry run concluído." : `Backup concluído em ${backedUpAt}.`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
