import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { EstoqueGateway } from "../../dominio/gateway/estoqueGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { resolverEmpresaRelatorio } from "../../dominio/regras/acessoRelatorios";
import { paraData } from "../../dominio/regras/datas";
import { consolidarLotes, normalizarLotesQuantidades } from "../../dominio/regras/lotes";
import { ehCarregamento } from "../../dominio/regras/tiposControle";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { atualizarRelatorioSchema, type DadosAtualizacaoRelatorio } from "../../helpers/validacao/schemas";
import { validarDados } from "../../helpers/validacao/validarDados";
import type { CasoDeUso } from "../casoDeUso";
import { erroEstoque } from "../estoque/erroEstoque";
import { fotoPertenceAoUsuario, validarPeriodo } from "./cadastrarRelatorio";
import { buscarRelatorioVisivel } from "./relatorioVisivel";
import type { RelatorioSerializado, SerializadorRelatorio } from "./serializarRelatorio";

export type AtualizarRelatorioInputDto = {
  perfil: PerfilUsuario;
  id: string;
  /** Body cru: validado só depois de confirmar que o relatório existe (404 antes de 400). */
  dados: unknown;
};

const CAMPOS_TEXTO = [
  "cliente",
  "produto",
  "quantidade",
  "placaVeiculo",
  "formularioTitulo",
  "unidadeCliente",
  "areaSetor",
  "tipoControle",
  "numeroOs",
  "realizadoPor",
] as const;

const erroParametro = (mensagem: string) => ErroPersonalizado.criar({ mensagem, status: StatusErro.erroParametro });

const isoOuNulo = (valor: string | null) => (valor ? new Date(valor).toISOString() : null);

type Dependencias = {
  relatorioGateway: RelatorioGateway;
  estoqueGateway: EstoqueGateway;
  serializador: SerializadorRelatorio;
};

/** PATCH parcial (admin). Alterar produto/lotes de um carregamento refaz a baixa de estoque. */
export class AtualizarRelatorio implements CasoDeUso<AtualizarRelatorioInputDto, RelatorioSerializado> {
  private constructor(private readonly deps: Dependencias) {}

  public static criar(deps: Dependencias) {
    return new AtualizarRelatorio(deps);
  }

  public async executar({ perfil, id, dados: corpo }: AtualizarRelatorioInputDto): Promise<RelatorioSerializado> {
    const item = await buscarRelatorioVisivel(this.deps.relatorioGateway, perfil, id);
    const dados = validarDados(atualizarRelatorioSchema, corpo, {
      mensagem: "Revise os dados do relatório.",
      detalharErros: true,
    });

    const salvo = await this.deps.relatorioGateway.salvar({ ...item, ...this.montarAlteracoes(item, dados, perfil) });

    const precisaBaixa = dados.lotesQuantidades !== undefined || dados.produto !== undefined;
    if (ehCarregamento(salvo.tipoControle) && precisaBaixa) {
      try {
        await this.deps.estoqueGateway.baixarCarregamento({
          relatorioId: salvo.id,
          produto: salvo.produto || "",
          lotesQuantidades: salvo.lotesQuantidades || [],
          usuarioId: perfil.id,
          usuarioNome: perfil.nome,
        });
      } catch (error) {
        throw erroEstoque(error, "Relatório salvo, mas a baixa de estoque falhou.", {
          relatorio: await this.deps.serializador.comFotosAssinadas(salvo),
        });
      }
    }

    return this.deps.serializador.comFotosAssinadas(salvo);
  }

  private montarAlteracoes(item: Relatorio, dados: DadosAtualizacaoRelatorio, perfil: PerfilUsuario) {
    const update: Partial<Relatorio> = {};

    if (dados.empresa !== undefined) {
      const empresa = resolverEmpresaRelatorio(perfil, dados.empresa);
      if (!empresa) throw erroParametro("Informe uma empresa permitida para o relatório.");
      update.empresa = empresa;
    }
    for (const campo of CAMPOS_TEXTO) {
      if (dados[campo] !== undefined) update[campo] = dados[campo]?.trim() || "";
    }
    if (dados.dataTratamento !== undefined) update.dataTratamento = new Date(dados.dataTratamento).toISOString();
    if (dados.dataInicio !== undefined) update.dataInicio = isoOuNulo(dados.dataInicio);
    if (dados.dataFim !== undefined) update.dataFim = isoOuNulo(dados.dataFim);
    validarPeriodo(
      paraData(update.dataInicio !== undefined ? update.dataInicio : item.dataInicio),
      paraData(update.dataFim !== undefined ? update.dataFim : item.dataFim),
    );

    if (dados.lotesQuantidades !== undefined) {
      update.lotesQuantidades = normalizarLotesQuantidades(dados.lotesQuantidades);
    }
    if (dados.lotes !== undefined || dados.lotesQuantidades !== undefined || dados.numeroOs !== undefined) {
      // Lotes informados substituem; nova lista de quantidades descarta os lotes avulsos anteriores.
      const lotesBase = dados.lotes !== undefined
        ? dados.lotes
        : dados.lotesQuantidades !== undefined
          ? []
          : item.lotes || [];
      update.lotes = consolidarLotes(
        lotesBase,
        (update.lotesQuantidades || item.lotesQuantidades || []).map((linha) => linha.lote),
        [update.numeroOs || item.numeroOs || ""],
      );
    }
    if (dados.dados !== undefined) update.dados = dados.dados;
    if (dados.fotos !== undefined) {
      const fotosExistentes = new Set((item.fotos || []).map((foto) => foto.chave));
      const fotosInvalidas = dados.fotos.filter((foto) =>
        !fotosExistentes.has(foto.chave) && !fotoPertenceAoUsuario(foto.chave, perfil.id),
      );
      if (fotosInvalidas.length) {
        throw erroParametro("Uma ou mais evidências não pertencem a este relatório ou usuário.");
      }
      update.fotos = dados.fotos;
    }

    return update;
  }
}
