import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import { agregarPastasDeRelatorios, mesclarPastasAgregadas } from "../../dominio/regras/pastasRelatorios";
import type { FiltrosRelatoriosQuery } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import type { CarregarRelatoriosFiltrados } from "./carregarRelatoriosFiltrados";

export type ListarPastasRelatoriosInputDto = {
  perfil: PerfilUsuario;
  filtros: FiltrosRelatoriosQuery;
};

export type PastaRelatorios = {
  tipoControle: string;
  total: number;
  latestDate: Date | string | null;
  cover: string;
};

export class ListarPastasRelatorios implements CasoDeUso<ListarPastasRelatoriosInputDto, { pastas: PastaRelatorios[] }> {
  private constructor(
    private readonly carregarRelatorios: CarregarRelatoriosFiltrados,
    private readonly armazenamento: ArmazenamentoGateway,
  ) {}

  public static criar(carregarRelatorios: CarregarRelatoriosFiltrados, armazenamento: ArmazenamentoGateway) {
    return new ListarPastasRelatorios(carregarRelatorios, armazenamento);
  }

  public async executar(input: ListarPastasRelatoriosInputDto) {
    const pastas = mesclarPastasAgregadas(agregarPastasDeRelatorios(await this.carregarRelatorios.executar(input)));
    return {
      pastas: await Promise.all(pastas.map(async (pasta) => ({
        tipoControle: pasta.tipoControle,
        total: pasta.total,
        latestDate: pasta.latestDate,
        cover: (pasta.coverChave && await this.armazenamento.assinarUrl(pasta.coverChave)) || pasta.coverUrl || "",
      }))),
    };
  }
}
