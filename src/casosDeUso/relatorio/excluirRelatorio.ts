import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { EstoqueGateway } from "../../dominio/gateway/estoqueGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { DIAS_STANDBY_EXCLUSAO, marcarExclusaoStandby } from "../../dominio/regras/exclusaoRelatorio";
import { ehCarregamento } from "../../dominio/regras/tiposControle";
import type { CasoDeUso } from "../casoDeUso";
import { erroEstoque } from "../estoque/erroEstoque";
import { buscarRelatorioVisivel } from "./relatorioVisivel";

export type ExcluirRelatorioInputDto = { perfil: PerfilUsuario; id: string };

export type ExcluirRelatorioOutputDto = {
  mensagem: string;
  id: string;
  excluidoEm: string | Date | null | undefined;
  excluirApos: string | Date | null | undefined;
};

/** Soft delete com purge após 7 dias; carregamentos têm o estoque estornado antes. */
export class ExcluirRelatorio implements CasoDeUso<ExcluirRelatorioInputDto, ExcluirRelatorioOutputDto> {
  private constructor(
    private readonly relatorioGateway: RelatorioGateway,
    private readonly estoqueGateway: EstoqueGateway,
  ) {}

  public static criar(relatorioGateway: RelatorioGateway, estoqueGateway: EstoqueGateway) {
    return new ExcluirRelatorio(relatorioGateway, estoqueGateway);
  }

  public async executar({ perfil, id }: ExcluirRelatorioInputDto): Promise<ExcluirRelatorioOutputDto> {
    const item = await buscarRelatorioVisivel(this.relatorioGateway, perfil, id);

    if (ehCarregamento(item.tipoControle)) {
      try {
        await this.estoqueGateway.estornarCarregamento({
          relatorioId: item.id,
          usuarioId: perfil.id,
          usuarioNome: perfil.nome,
        });
      } catch (error) {
        throw erroEstoque(error, "Não foi possível estornar o estoque deste carregamento.");
      }
    }

    const standby = marcarExclusaoStandby(item);
    await this.relatorioGateway.salvar(standby);
    return {
      mensagem: `Relatório movido para exclusão. Será removido definitivamente em ${DIAS_STANDBY_EXCLUSAO} dias.`,
      id: standby.id,
      excluidoEm: standby.excluidoEm,
      excluirApos: standby.excluirApos,
    };
  }
}
