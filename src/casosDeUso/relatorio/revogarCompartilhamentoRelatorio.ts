import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import { revogarCompartilhamento } from "../../dominio/regras/compartilhamento";
import type { CasoDeUso } from "../casoDeUso";
import { relatorioNaoEncontrado } from "./relatorioVisivel";

export type RevogarCompartilhamentoRelatorioInputDto = { perfil: PerfilUsuario; id: string };

/** Aceita relatórios já marcados para exclusão (revogar nunca é prejudicial). */
export class RevogarCompartilhamentoRelatorio implements CasoDeUso<RevogarCompartilhamentoRelatorioInputDto, void> {
  private constructor(private readonly relatorioGateway: RelatorioGateway) {}

  public static criar(relatorioGateway: RelatorioGateway) {
    return new RevogarCompartilhamentoRelatorio(relatorioGateway);
  }

  public async executar({ perfil, id }: RevogarCompartilhamentoRelatorioInputDto): Promise<void> {
    const item = await this.relatorioGateway.buscarPorId(id);
    if (!item || !relatorioVisivelPara(perfil, item)) throw relatorioNaoEncontrado();
    await this.relatorioGateway.salvar({ ...item, compartilhamento: revogarCompartilhamento(item) });
  }
}
