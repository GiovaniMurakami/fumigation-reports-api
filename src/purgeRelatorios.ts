import { PurgarRelatoriosExpirados } from "./casosDeUso/relatorio/purgarRelatoriosExpirados";
import { RelatorioDynamoRepositorio } from "./infra/dynamodb/repositorios/relatorioDynamoRepositorio";

export async function purgarRelatoriosExpirados(agora = new Date()) {
  return PurgarRelatoriosExpirados.criar(RelatorioDynamoRepositorio.criar()).executar({ agora });
}

export async function handler() {
  const resultado = await purgarRelatoriosExpirados();
  console.log("purgeRelatorios", resultado);
  return { statusCode: 200, body: JSON.stringify(resultado) };
}
