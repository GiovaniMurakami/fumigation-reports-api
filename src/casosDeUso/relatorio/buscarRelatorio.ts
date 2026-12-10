import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import type { CasoDeUso } from "../casoDeUso";
import { buscarRelatorioVisivel } from "./relatorioVisivel";
import type { RelatorioSerializado, SerializadorRelatorio } from "./serializarRelatorio";

export type BuscarRelatorioInputDto = { perfil: PerfilUsuario; id: string };

export class BuscarRelatorio implements CasoDeUso<BuscarRelatorioInputDto, RelatorioSerializado> {
  private constructor(
    private readonly relatorioGateway: RelatorioGateway,
    private readonly serializador: SerializadorRelatorio,
  ) {}

  public static criar(relatorioGateway: RelatorioGateway, serializador: SerializadorRelatorio) {
    return new BuscarRelatorio(relatorioGateway, serializador);
  }

  public async executar({ perfil, id }: BuscarRelatorioInputDto): Promise<RelatorioSerializado> {
    const item = await buscarRelatorioVisivel(this.relatorioGateway, perfil, id);
    return this.serializador.comFotosAssinadas(item, { incluirLinkCompartilhamento: true });
  }
}
