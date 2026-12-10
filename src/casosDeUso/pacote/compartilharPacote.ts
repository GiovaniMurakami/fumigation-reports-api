import type { PacoteCompartilhamento } from "../../dominio/entidade/pacoteCompartilhamento";
import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { PacoteGateway } from "../../dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import {
  gerarTokenCompartilhamento,
  idPacoteCompartilhamento,
  obterOuCriarCompartilhamento,
  rotuloClienteRelatorio,
} from "../../dominio/regras/compartilhamento";
import { relatorioExcluido } from "../../dominio/regras/exclusaoRelatorio";
import { normalizarTipoControle } from "../../dominio/regras/tiposControle";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";
import { urlPacoteOuLocal } from "../../helpers/urlsPublicas";
import type { DadosCompartilharPacote } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export type CompartilharPacoteInputDto = { perfil: PerfilUsuario; dados: DadosCompartilharPacote };

export type CompartilharPacoteOutputDto = {
  url: string;
  weekKey: string;
  inicio: string;
  fim: string;
  tipoControle: string;
  cliente: string;
  total: number;
};

/**
 * Pacote público (semana/dia + tipo e/ou cliente). Cada relatório do pacote ganha link próprio;
 * o token do pacote é reutilizado enquanto estiver ativo.
 */
export class CompartilharPacote implements CasoDeUso<CompartilharPacoteInputDto, CompartilharPacoteOutputDto> {
  private constructor(
    private readonly relatorioGateway: RelatorioGateway,
    private readonly pacoteGateway: PacoteGateway,
  ) {}

  public static criar(relatorioGateway: RelatorioGateway, pacoteGateway: PacoteGateway) {
    return new CompartilharPacote(relatorioGateway, pacoteGateway);
  }

  public async executar({ perfil, dados }: CompartilharPacoteInputDto): Promise<CompartilharPacoteOutputDto> {
    const { weekKey, inicio, fim, tipoControle, cliente } = dados;
    const visiveis = await this.relatoriosDoPacote(perfil, dados);
    if (!visiveis.length) {
      throw ErroPersonalizado.criar({
        mensagem: "Nenhum relatório válido para montar o pacote.",
        status: StatusErro.erroNaoEncontrado,
      });
    }

    const idsFinais: string[] = [];
    for (const item of visiveis) {
      const { compartilhamento, criado } = obterOuCriarCompartilhamento(item);
      if (criado) {
        await this.relatorioGateway.salvar({ ...item, compartilhamento });
      }
      idsFinais.push(item.id);
    }

    const pacoteId = idPacoteCompartilhamento(weekKey, { tipoControle, cliente });
    const existente = await this.pacoteGateway.buscarPorId(pacoteId);
    let token = existente?.ativo && existente.token ? existente.token : "";
    let hash = existente?.ativo && existente.tokenHash ? existente.tokenHash : "";
    if (!token || !hash) {
      const gerado = gerarTokenCompartilhamento();
      token = gerado.token;
      hash = gerado.compartilhamento.tokenHash || tokenHash(token);
    }

    const pacote: PacoteCompartilhamento = {
      id: pacoteId,
      weekKey,
      inicio: inicio || existente?.inicio || "",
      fim: fim || existente?.fim || "",
      tipoControle: tipoControle || existente?.tipoControle || "",
      cliente: cliente || existente?.cliente || "",
      relatorioIds: idsFinais,
      token,
      tokenHash: hash,
      ativo: true,
      criadoEm: existente?.criadoEm || new Date().toISOString(),
      criadoPor: perfil.id,
      createdAt: existente?.createdAt,
    };
    await this.pacoteGateway.salvar(pacote);

    return {
      url: urlPacoteOuLocal(token),
      weekKey,
      inicio: pacote.inicio,
      fim: pacote.fim,
      tipoControle: pacote.tipoControle,
      cliente: pacote.cliente || "",
      total: idsFinais.length,
    };
  }

  /** Ignora silenciosamente ids inexistentes, excluídos, invisíveis ou fora do tipo/cliente do pacote. */
  private async relatoriosDoPacote(perfil: PerfilUsuario, dados: DadosCompartilharPacote) {
    const visiveis: Relatorio[] = [];
    for (const relatorioId of dados.relatorioIds) {
      const item = await this.relatorioGateway.buscarPorId(relatorioId);
      if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfil, item)) continue;
      if (dados.tipoControle && normalizarTipoControle(item.tipoControle) !== dados.tipoControle) continue;
      if (dados.cliente && rotuloClienteRelatorio(item) !== dados.cliente) continue;
      visiveis.push(item);
    }
    return visiveis;
  }
}
