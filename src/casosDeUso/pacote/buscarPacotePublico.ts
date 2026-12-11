import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import type { PacoteGateway } from "../../dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { obterOuCriarCompartilhamento } from "../../dominio/regras/compartilhamento";
import { relatorioExcluido } from "../../dominio/regras/exclusaoRelatorio";
import { normalizarTipoControle } from "../../dominio/regras/tiposControle";
import type { Relatorio } from "../../dominio/entidade/relatorio";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";
import { urlCompartilhamentoOuLocal } from "../../helpers/urlsPublicas";
import type { CasoDeUso } from "../casoDeUso";

export type ItemPacotePublico = {
  id: string;
  numeroOs: string;
  empresa: string;
  cliente: string;
  unidadeCliente: string;
  dataTratamento: string | Date | null;
  tipoControle: string;
  capa: string;
  url: string;
};

export type PacotePublicoOutputDto = {
  weekKey: string;
  inicio: string;
  fim: string;
  tipoControle: string;
  cliente: string;
  titulo: string;
  total: number;
  itens: ItemPacotePublico[];
};

/** Página pública do pacote: relatórios excluídos somem; cada item recebe link público próprio. */
export class BuscarPacotePublico implements CasoDeUso<{ token: string }, PacotePublicoOutputDto> {
  private constructor(
    private readonly pacoteGateway: PacoteGateway,
    private readonly relatorioGateway: RelatorioGateway,
    private readonly armazenamento: ArmazenamentoGateway,
  ) {}

  public static criar(pacoteGateway: PacoteGateway, relatorioGateway: RelatorioGateway, armazenamento: ArmazenamentoGateway) {
    return new BuscarPacotePublico(pacoteGateway, relatorioGateway, armazenamento);
  }

  public async executar({ token }: { token: string }): Promise<PacotePublicoOutputDto> {
    const pacote = await this.pacoteGateway.buscarPorTokenHash(tokenHash(token));
    if (!pacote?.ativo) {
      throw ErroPersonalizado.criar({
        mensagem: "Este pacote não existe ou foi revogado.",
        status: StatusErro.erroNaoEncontrado,
      });
    }

    const itens: ItemPacotePublico[] = [];
    for (const id of pacote.relatorioIds || []) {
      const relatorio = await this.relatorioGateway.buscarPorId(id);
      if (!relatorio || relatorioExcluido(relatorio)) continue;
      const { token: tokenRelatorio, compartilhamento, salvar } = obterOuCriarCompartilhamento(relatorio);
      if (salvar) {
        await this.relatorioGateway.salvar({ ...relatorio, compartilhamento });
      }
      itens.push({
        id: relatorio.id,
        numeroOs: relatorio.numeroOs || "",
        empresa: relatorio.empresa || "",
        cliente: relatorio.cliente || "",
        unidadeCliente: relatorio.unidadeCliente || "",
        dataTratamento: relatorio.dataTratamento || null,
        tipoControle: normalizarTipoControle(relatorio.tipoControle),
        capa: await this.urlCapa(relatorio),
        url: urlCompartilhamentoOuLocal(tokenRelatorio),
      });
    }

    const titulo = pacote.tipoControle
      || (pacote.cliente ? `Cliente: ${pacote.cliente}` : "Pacote de relatórios");
    return {
      weekKey: pacote.weekKey,
      inicio: pacote.inicio,
      fim: pacote.fim,
      tipoControle: pacote.tipoControle || titulo,
      cliente: pacote.cliente || "",
      titulo,
      total: itens.length,
      itens,
    };
  }

  private async urlCapa(relatorio: Relatorio) {
    const capa = relatorio.fotos?.[0];
    if (!capa?.chave) return capa?.url || "";
    return (await this.armazenamento.assinarUrl(capa.chave)) || capa.url || "";
  }
}
