import { devePurgarRelatorio } from "./casosDeUso/relatorio/exclusaoRelatorio";
import * as repo from "./infra/dynamodb/repositorio";

export async function purgarRelatoriosExpirados(agora = new Date()) {
  const todos = await repo.listRelatorios();
  const alvos = todos.filter((item) => devePurgarRelatorio(item, agora));
  let removidos = 0;

  for (const item of alvos) {
    await repo.deleteById("relatorio", item.id);
    removidos += 1;
  }

  return { analisados: todos.length, removidos, ids: alvos.map((item) => item.id) };
}

export async function handler() {
  const resultado = await purgarRelatoriosExpirados();
  console.log("purgeRelatorios", resultado);
  return { statusCode: 200, body: JSON.stringify(resultado) };
}
