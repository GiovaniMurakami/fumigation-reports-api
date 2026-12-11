/**
 * Adiciona à tabela existente os índices de token (GSI3/GSI4, KEYS_ONLY) e liga o TTL usado
 * pelo limitador de tentativas. Idempotente: pula o que já existe.
 *
 * Rodar ANTES do deploy (os índices levam alguns minutos para ficar ACTIVE) e, em seguida,
 * o backfill (scripts/backfillIndicesTokens.ts).
 *
 * Uso:
 *   npx tsx scripts/adicionarIndicesTokens.ts
 *
 * Variáveis opcionais:
 *   DYNAMODB_RELATORIOS_TABLE (default GalpexRelatorios)
 *   AWS_REGION (default us-east-1)
 */
import {
  DescribeTableCommand,
  DescribeTimeToLiveCommand,
  DynamoDBClient,
  UpdateTableCommand,
  UpdateTimeToLiveCommand,
} from "@aws-sdk/client-dynamodb";
import { ATRIBUTO_TTL } from "../src/infra/dynamodb/repositorios/limiteTentativasDynamoRepositorio";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";
const client = new DynamoDBClient({ region });

const INDICES = [
  { IndexName: "GSI3", atributo: "gsi3pk" },
  { IndexName: "GSI4", atributo: "gsi4pk" },
];

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function aguardarIndiceAtivo(indexName: string) {
  for (;;) {
    const { Table } = await client.send(new DescribeTableCommand({ TableName: tableName }));
    const indice = Table?.GlobalSecondaryIndexes?.find((item) => item.IndexName === indexName);
    console.log(`  ${indexName}: ${indice?.IndexStatus || "?"}`);
    if (indice?.IndexStatus === "ACTIVE" && Table?.TableStatus === "ACTIVE") return;
    await esperar(15_000);
  }
}

async function main() {
  // DynamoDB aceita um GSI novo por UpdateTable; cria e espera um de cada vez.
  for (const { IndexName, atributo } of INDICES) {
    const { Table } = await client.send(new DescribeTableCommand({ TableName: tableName }));
    if (Table?.GlobalSecondaryIndexes?.some((item) => item.IndexName === IndexName)) {
      console.log(`${IndexName} já existe.`);
      await aguardarIndiceAtivo(IndexName);
      continue;
    }
    console.log(`Criando ${IndexName} (${atributo}) em ${tableName}...`);
    await client.send(new UpdateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: atributo, AttributeType: "S" }],
      GlobalSecondaryIndexUpdates: [{
        Create: {
          IndexName,
          KeySchema: [{ AttributeName: atributo, KeyType: "HASH" }],
          Projection: { ProjectionType: "KEYS_ONLY" },
        },
      }],
    }));
    await aguardarIndiceAtivo(IndexName);
  }

  const ttl = await client.send(new DescribeTimeToLiveCommand({ TableName: tableName }));
  const status = ttl.TimeToLiveDescription?.TimeToLiveStatus;
  if (status === "ENABLED" || status === "ENABLING") {
    console.log(`TTL já ligado (${ttl.TimeToLiveDescription?.AttributeName}).`);
  } else {
    await client.send(new UpdateTimeToLiveCommand({
      TableName: tableName,
      TimeToLiveSpecification: { AttributeName: ATRIBUTO_TTL, Enabled: true },
    }));
    console.log(`TTL ligado em ${ATRIBUTO_TTL}.`);
  }

  console.log(`Índices de token prontos em ${tableName} (${region}).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
