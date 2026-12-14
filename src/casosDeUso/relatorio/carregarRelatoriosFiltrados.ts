import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { relatorioVisivelPara } from "../../dominio/regras/acessoRelatorios";
import { chaveDataOsDeIso } from "../../dominio/regras/datas";
import { filtrarRelatoriosAtivos } from "../../dominio/regras/exclusaoRelatorio";
import { relatorioBateFiltros } from "../../dominio/regras/filtrosRelatorios";
import { normalizarLote } from "../../dominio/regras/lotes";
import { variantesTipoControle } from "../../dominio/regras/tiposControle";
import type { FiltrosRelatoriosQuery } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export type CarregarRelatoriosFiltradosInputDto = {
  perfil: PerfilUsuario;
  filtros: FiltrosRelatoriosQuery;
};

/** Relatórios ativos visíveis ao perfil que batem com lote, dataOs, período (dataTratamento) e tipo. */
export class CarregarRelatoriosFiltrados implements CasoDeUso<CarregarRelatoriosFiltradosInputDto, Relatorio[]> {
  private constructor(private readonly relatorioGateway: RelatorioGateway) {}

  public static criar(relatorioGateway: RelatorioGateway) {
    return new CarregarRelatoriosFiltrados(relatorioGateway);
  }

  public async executar({ perfil, filtros }: CarregarRelatoriosFiltradosInputDto): Promise<Relatorio[]> {
    const lote = filtros.lote !== undefined ? normalizarLote(filtros.lote) : "";
    const dataOs = filtros.dataOs !== undefined ? chaveDataOsDeIso(filtros.dataOs) : "";
    const dataInicio = filtros.dataInicio?.trim() || "";
    const dataFim = filtros.dataFim?.trim() || "";
    const tipoControle = filtros.tipoControle?.trim() || "";
    const tiposControle = tipoControle ? variantesTipoControle(tipoControle) : undefined;

    const ativos = filtrarRelatoriosAtivos(await this.relatorioGateway.listar());
    return ativos.filter((item) =>
      relatorioVisivelPara(perfil, item)
      && relatorioBateFiltros(item, { lote, dataOs, dataInicio, dataFim, tiposControle }),
    );
  }
}
