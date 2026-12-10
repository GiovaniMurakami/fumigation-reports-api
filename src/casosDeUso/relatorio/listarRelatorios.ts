import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import { ordenarRelatorios, type OrdenacaoRelatorios } from "../../dominio/regras/filtrosRelatorios";
import type { FiltrosRelatoriosQuery } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import type { CarregarRelatoriosFiltrados } from "./carregarRelatoriosFiltrados";
import type { RelatorioSerializado, SerializadorRelatorio } from "./serializarRelatorio";

export type ListarRelatoriosInputDto = {
  perfil: PerfilUsuario;
  filtros: FiltrosRelatoriosQuery;
  ordenar: OrdenacaoRelatorios;
  pagina: number;
  limite: number;
};

export type ListarRelatoriosOutputDto = {
  itens: RelatorioSerializado[];
  paginacao: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
    temProximaPagina: boolean;
    temPaginaAnterior: boolean;
  };
};

export class ListarRelatorios implements CasoDeUso<ListarRelatoriosInputDto, ListarRelatoriosOutputDto> {
  private constructor(
    private readonly carregarRelatorios: CarregarRelatoriosFiltrados,
    private readonly serializador: SerializadorRelatorio,
  ) {}

  public static criar(carregarRelatorios: CarregarRelatoriosFiltrados, serializador: SerializadorRelatorio) {
    return new ListarRelatorios(carregarRelatorios, serializador);
  }

  public async executar({ perfil, filtros, ordenar, pagina, limite }: ListarRelatoriosInputDto): Promise<ListarRelatoriosOutputDto> {
    const ordenados = ordenarRelatorios(await this.carregarRelatorios.executar({ perfil, filtros }), ordenar);
    const total = ordenados.length;
    const totalPaginas = Math.ceil(total / limite) || 1;
    const inicio = (pagina - 1) * limite;
    const itens = ordenados.slice(inicio, inicio + limite);

    return {
      itens: await Promise.all(itens.map((item) => this.serializador.comFotosAssinadas(item))),
      paginacao: {
        pagina,
        limite,
        total,
        totalPaginas,
        temProximaPagina: pagina < totalPaginas,
        temPaginaAnterior: pagina > 1,
      },
    };
  }
}
