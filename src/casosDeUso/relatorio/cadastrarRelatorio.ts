import { v4 as uuid } from "uuid";
import type { CadastroGlobal } from "../../dominio/entidade/cadastroGlobal";
import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { EstoqueGateway } from "../../dominio/gateway/estoqueGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { resolverEmpresaRelatorio } from "../../dominio/regras/acessoRelatorios";
import { consolidarLotes, normalizarLotesQuantidades } from "../../dominio/regras/lotes";
import { ehCarregamento } from "../../dominio/regras/tiposControle";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { DadosRelatorio } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import { erroEstoque } from "../estoque/erroEstoque";
import type { GerarNumeroOs } from "./gerarNumeroOs";
import type { NotificarCriacaoRelatorio } from "./notificarCriacaoRelatorio";
import type { RelatorioSerializado, SerializadorRelatorio } from "./serializarRelatorio";

export const FORMULARIO_TITULO_PADRAO = "Registro de controle de pragas";

export type CadastrarRelatorioInputDto = {
  perfil: PerfilUsuario;
  dados: DadosRelatorio;
};

const erroParametro = (mensagem: string) => ErroPersonalizado.criar({ mensagem, status: StatusErro.erroParametro });

export const fotoPertenceAoUsuario = (chave: string, usuarioId: string) => chave.startsWith(`fumigacao/${usuarioId}/`);

export function validarPeriodo(dataInicio: Date | null, dataFim: Date | null) {
  if (dataInicio && dataFim && dataFim < dataInicio) {
    throw erroParametro("A data de fim não pode ser anterior à data de início.");
  }
}

type Dependencias = {
  relatorioGateway: RelatorioGateway;
  cadastroGateway: CadastroGateway;
  estoqueGateway: EstoqueGateway;
  gerarNumeroOs: GerarNumeroOs;
  notificarCriacao: NotificarCriacaoRelatorio;
  serializador: SerializadorRelatorio;
};

/**
 * Grava o relatório com OS sequencial, dá baixa de estoque em carregamentos (desfazendo a gravação
 * se a baixa falhar) e notifica por e-mail sem bloquear a criação.
 */
export class CadastrarRelatorio implements CasoDeUso<CadastrarRelatorioInputDto, RelatorioSerializado> {
  private constructor(private readonly deps: Dependencias) {}

  public static criar(deps: Dependencias) {
    return new CadastrarRelatorio(deps);
  }

  public async executar({ perfil, dados }: CadastrarRelatorioInputDto): Promise<RelatorioSerializado> {
    if (dados.fotos.some((foto) => !fotoPertenceAoUsuario(foto.chave, perfil.id))) {
      throw erroParametro("Uma ou mais evidências não pertencem a este usuário.");
    }

    const dataTratamento = dados.dataTratamento ? new Date(dados.dataTratamento) : new Date();
    const dataInicio = dados.dataInicio ? new Date(dados.dataInicio) : null;
    const dataFim = dados.dataFim ? new Date(dados.dataFim) : null;
    validarPeriodo(dataInicio, dataFim);

    const empresa = resolverEmpresaRelatorio(perfil, dados.empresa);
    if (!empresa) throw erroParametro("Informe a empresa do relatório.");

    const relatorioId = uuid();
    const numeroOs = await this.deps.gerarNumeroOs.executar({ dataTratamento, empresa, relatorioId });
    const lotesQuantidades = normalizarLotesQuantidades(dados.lotesQuantidades || []);
    const lotes = consolidarLotes(dados.lotes || [], lotesQuantidades.map((item) => item.lote), [numeroOs]);
    const assinaturas = await this.resolverAssinaturas(dados.assinaturaIds || []);

    const agora = new Date().toISOString();
    const { assinaturaIds: _assinaturaIds, ...dadosRelatorio } = dados;
    const relatorio = await this.deps.relatorioGateway.salvar({
      ...dadosRelatorio,
      empresa,
      assinaturas,
      dataTratamento: dataTratamento.toISOString(),
      dataInicio: dataInicio ? dataInicio.toISOString() : null,
      dataFim: dataFim ? dataFim.toISOString() : null,
      lotes,
      lotesQuantidades,
      numeroOs,
      formularioTitulo: dados.formularioTitulo || FORMULARIO_TITULO_PADRAO,
      id: relatorioId,
      usuarioId: perfil.id,
      createdAt: agora,
      updatedAt: agora,
    });

    if (ehCarregamento(relatorio.tipoControle)) {
      await this.baixarEstoque(relatorio, perfil);
    }

    try {
      await this.deps.notificarCriacao.executar(relatorio);
    } catch (emailError) {
      console.error("Falha ao notificar criação de relatório por e-mail:", emailError);
    }

    return this.deps.serializador.comFotosAssinadas(relatorio);
  }

  private async resolverAssinaturas(assinaturaIds: string[]) {
    if (!assinaturaIds.length) return [];
    const cadastro: CadastroGlobal | null = await this.deps.cadastroGateway.buscarCadastroGlobal();
    const ids = new Set(assinaturaIds);
    return (cadastro?.assinaturas || []).filter((assinatura) => ids.has(assinatura.id));
  }

  private async baixarEstoque(relatorio: Relatorio, perfil: PerfilUsuario) {
    try {
      await this.deps.estoqueGateway.baixarCarregamento({
        relatorioId: relatorio.id,
        produto: relatorio.produto || "",
        lotesQuantidades: relatorio.lotesQuantidades || [],
        usuarioId: perfil.id,
        usuarioNome: perfil.nome,
      });
    } catch (error) {
      await this.deps.relatorioGateway.excluir(relatorio.id);
      throw erroEstoque(error, "Não foi possível dar baixa no estoque.");
    }
  }
}
