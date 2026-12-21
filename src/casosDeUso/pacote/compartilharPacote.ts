import type { PacoteCompartilhamento } from "../../dominio/entidade/pacoteCompartilhamento";
import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { PacoteGateway } from "../../dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import {
  escopoPacote,
  idPacoteCompartilhamento,
  obterOuCriarCompartilhamento,
  resolverTokenCompartilhamento,
  rotuloClienteRelatorio,
} from "../../dominio/regras/compartilhamento";
import { relatorioExcluido } from "../../dominio/regras/exclusaoRelatorio";
import { normalizarTipoControle } from "../../dominio/regras/tiposControle";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { urlPacoteOuLocal } from "../../helpers/urlsPublicas";
import type { DadosCompartilharPacote } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

function pertenceAosTipos(item: Relatorio, { tipoControle, tiposControle = [] }: DadosCompartilharPacote) {
  const tipo = normalizarTipoControle(item.tipoControle);
  if (tiposControle.length) return tiposControle.includes(tipo);
  return !tipoControle || tipo === tipoControle;
}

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
 * Pacote público (semana/dia + tipo(s) e/ou cliente) por escopo do perfil (empresas + tipos):
 * perfis com visibilidade diferente nunca compartilham o mesmo pacote. Cada relatório do pacote
 * ganha link próprio; o token do pacote é reutilizado enquanto estiver ativo.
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
      const { compartilhamento, salvar } = obterOuCriarCompartilhamento(item);
      if (salvar) {
        await this.relatorioGateway.salvar({ ...item, compartilhamento });
      }
      idsFinais.push(item.id);
    }

    const escopo = escopoPacote(perfil);
    const pacoteId = idPacoteCompartilhamento(weekKey, { tipoControle, cliente }, escopo);
    const existente = await this.pacoteGateway.buscarPorId(pacoteId);
    if (existente && existente.escopo !== escopo) {
      throw ErroPersonalizado.criar({ mensagem: "Pacote pertence a outro escopo.", status: StatusErro.erroConflito });
    }
    const { token, estado } = resolverTokenCompartilhamento("pacote", pacoteId, existente);

    const pacote: PacoteCompartilhamento = {
      id: pacoteId,
      weekKey,
      inicio: inicio || existente?.inicio || "",
      fim: fim || existente?.fim || "",
      tipoControle: tipoControle || existente?.tipoControle || "",
      cliente: cliente || existente?.cliente || "",
      relatorioIds: idsFinais,
      ...estado,
      escopo,
      empresas: [...perfil.empresas].sort(),
      tiposControleEscopo: [...perfil.tiposControle].sort(),
      criadoEm: existente?.criadoEm || new Date().toISOString(),
      criadoPor: existente?.criadoPor || perfil.id,
      atualizadoPor: perfil.id,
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
      if (!pertenceAosTipos(item, dados)) continue;
      if (dados.cliente && rotuloClienteRelatorio(item) !== dados.cliente) continue;
      visiveis.push(item);
    }
    return visiveis;
  }
}
