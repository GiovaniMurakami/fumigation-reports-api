import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import {
  agregarRelatoriosSemanais,
  montarSemanasRelatorios,
  type SemanaRelatorios,
} from "../../dominio/regras/semanaisRelatorios";
import type { FiltrosRelatoriosQuery } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import type { CarregarRelatoriosFiltrados } from "./carregarRelatoriosFiltrados";

export type ListarRelatoriosSemanaisInputDto = {
  perfil: PerfilUsuario;
  filtros: FiltrosRelatoriosQuery;
};

export class ListarRelatoriosSemanais implements CasoDeUso<ListarRelatoriosSemanaisInputDto, { semanas: SemanaRelatorios[] }> {
  private constructor(private readonly carregarRelatorios: CarregarRelatoriosFiltrados) {}

  public static criar(carregarRelatorios: CarregarRelatoriosFiltrados) {
    return new ListarRelatoriosSemanais(carregarRelatorios);
  }

  public async executar(input: ListarRelatoriosSemanaisInputDto) {
    const relatorios = await this.carregarRelatorios.executar(input);
    return { semanas: montarSemanasRelatorios(agregarRelatoriosSemanais(relatorios)) };
  }
}
