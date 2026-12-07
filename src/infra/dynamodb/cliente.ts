import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";

let docClient: DynamoDBDocumentClient | null = null;

export function obterTabelaRelatorios() {
  return process.env.DYNAMODB_RELATORIOS_TABLE || "GalpexRelatorios";
}

export function obterDocClient() {
  if (!docClient) {
    docClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return docClient;
}
