import type { PacoteCompartilhamento } from "../../dominio/entidade/pacoteCompartilhamento";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { PacoteGateway } from "../../dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import {
  ESCOPO_TODAS,
  escopoPacote,
  estadoRevogado,
  idPacoteCompartilhamento,
  idPacoteSemanal,
} from "../../dominio/regras/compartilhamento";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { DadosRevogarPacote } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export type RevogarPacoteInputDto = { perfil: PerfilUsuario; dados: DadosRevogarPacote };

/**
 * Revoga o pacote do escopo do perfil e, se existir, o pacote legado (sem escopo) com os mesmos filtros,
 * desde que todos os relatórios dele sejam visíveis ao perfil.
 */
export class RevogarPacote implements CasoDeUso<RevogarPacoteInputDto, void> {
  private constructor(
    private readonly pacoteGateway: PacoteGateway,
    private readonly relatorioGateway: RelatorioGateway,
  ) {}

  public static criar(pacoteGateway: PacoteGateway, relatorioGateway: RelatorioGateway) {
    return new RevogarPacote(pacoteGateway, relatorioGateway);
  }

  public async executar({ perfil, dados }: RevogarPacoteInputDto): Promise<void> {
    const { weekKey, tipoControle, cliente } = dados;
    const escopo = escopoPacote(perfil);
    const ids = new Set([
      idPacoteCompartilhamento(weekKey, { tipoControle, cliente }, escopo),
      idPacoteCompartilhamento(weekKey, { tipoControle, cliente }),
      // Pacotes antigos (só por tipo) usavam o id semanal.
      ...(tipoControle && !cliente ? [idPacoteSemanal(weekKey, tipoControle)] : []),
    ]);

    let revogados = 0;
    for (const id of ids) {
      const pacote = await this.pacoteGateway.buscarPorId(id);
      if (!pacote || !(await this.podeRevogar(perfil, escopo, pacote))) continue;
      const { token: _legado, ...resto } = pacote;
      await this.pacoteGateway.salvar({ ...resto, ...estadoRevogado(pacote), atualizadoPor: perfil.id });
      revogados += 1;
    }

    if (!revogados) {
      throw ErroPersonalizado.criar({ mensagem: "Pacote não encontrado.", status: StatusErro.erroNaoEncontrado });
    }
  }

  private async podeRevogar(perfil: PerfilUsuario, escopo: string, pacote: PacoteCompartilhamento) {
    if (pacote.escopo) return pacote.escopo === escopo;
    if (escopo === ESCOPO_TODAS) return true;
    let algumVisivel = false;
    for (const id of pacote.relatorioIds || []) {
      const relatorio = await this.relatorioGateway.buscarPorId(id);
      if (!relatorio) continue;
      if (!relatorioVisivelPara(perfil, relatorio)) return false;
      algumVisivel = true;
    }
    return algumVisivel;
  }
}
