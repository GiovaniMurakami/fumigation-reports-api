import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import { montarDiasRelatorios, type DiaRelatorios } from "../../dominio/regras/diariosRelatorios";
import type { FiltrosRelatoriosQuery } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import type { CarregarRelatoriosFiltrados } from "./carregarRelatoriosFiltrados";

export type ListarRelatoriosDiariosInputDto = {
  perfil: PerfilUsuario;
  filtros: FiltrosRelatoriosQuery & { tipoControle: string };
};

export type ListarRelatoriosDiariosOutputDto = {
  dias: DiaRelatorios[];
  total: number;
  tipoControle: string;
};

export class ListarRelatoriosDiarios implements CasoDeUso<ListarRelatoriosDiariosInputDto, ListarRelatoriosDiariosOutputDto> {
  private constructor(private readonly carregarRelatorios: CarregarRelatoriosFiltrados) {}

  public static criar(carregarRelatorios: CarregarRelatoriosFiltrados) {
    return new ListarRelatoriosDiarios(carregarRelatorios);
  }

  public async executar(input: ListarRelatoriosDiariosInputDto): Promise<ListarRelatoriosDiariosOutputDto> {
    const dias = montarDiasRelatorios(await this.carregarRelatorios.executar(input));
    const total = dias.reduce((soma, dia) => soma + dia.total, 0);
    return { dias, total, tipoControle: input.filtros.tipoControle };
  }
}
