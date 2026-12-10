import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import { relatorioExcluido } from "../../dominio/regras/exclusaoRelatorio";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";

export const relatorioNaoEncontrado = () =>
  ErroPersonalizado.criar({ mensagem: "Relatório não encontrado.", status: StatusErro.erroNaoEncontrado });

/** Relatório ativo e visível ao perfil; caso contrário 404 (sem revelar existência). */
export async function buscarRelatorioVisivel(gateway: RelatorioGateway, perfil: PerfilUsuario, id: string): Promise<Relatorio> {
  const item = await gateway.buscarPorId(id);
  if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfil, item)) throw relatorioNaoEncontrado();
  return item;
}
