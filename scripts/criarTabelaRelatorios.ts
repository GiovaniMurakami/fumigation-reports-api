import {
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
} from "@aws-sdk/client-dynamodb";
import { ATRIBUTO_TTL } from "../src/infra/dynamodb/repositorios/limiteTentativasDynamoRepositorio";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
const tableName = process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";

async function main() {
  const client = new DynamoDBClient({ region });

  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    console.log(`Tabela ${tableName} já existe.`);
    return;
  } catch {
    // cria abaixo
  }

  try {
    await client.send(new CreateTableCommand({
      TableName: tableName,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [
        { AttributeName: "pk", AttributeType: "S" },
        { AttributeName: "sk", AttributeType: "S" },
        { AttributeName: "gsi1pk", AttributeType: "S" },
        { AttributeName: "gsi1sk", AttributeType: "S" },
        { AttributeName: "gsi2pk", AttributeType: "S" },
        { AttributeName: "gsi2sk", AttributeType: "S" },
        { AttributeName: "gsi3pk", AttributeType: "S" },
        { AttributeName: "gsi4pk", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "pk", KeyType: "HASH" },
        { AttributeName: "sk", KeyType: "RANGE" },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: "GSI1",
          KeySchema: [
            { AttributeName: "gsi1pk", KeyType: "HASH" },
            { AttributeName: "gsi1sk", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
        {
          IndexName: "GSI2",
          KeySchema: [
            { AttributeName: "gsi2pk", KeyType: "HASH" },
            { AttributeName: "gsi2sk", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "ALL" },
        },
        {
          IndexName: "GSI3",
          KeySchema: [{ AttributeName: "gsi3pk", KeyType: "HASH" }],
          Projection: { ProjectionType: "KEYS_ONLY" },
        },
        {
          IndexName: "GSI4",
          KeySchema: [{ AttributeName: "gsi4pk", KeyType: "HASH" }],
          Projection: { ProjectionType: "KEYS_ONLY" },
        },
      ],
    }));
  } catch (error) {
    if (!(error instanceof ResourceInUseException)) throw error;
  }

  await waitUntilTableExists({ client, maxWaitTime: 180 }, { TableName: tableName });
  await client.send(new UpdateTimeToLiveCommand({
    TableName: tableName,
    TimeToLiveSpecification: { AttributeName: ATRIBUTO_TTL, Enabled: true },
  }));
  console.log(`Tabela ${tableName} pronta em ${region}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
