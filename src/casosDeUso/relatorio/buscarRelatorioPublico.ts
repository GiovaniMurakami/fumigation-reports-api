import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";
import type { CasoDeUso } from "../casoDeUso";
import type { RelatorioSerializado, SerializadorRelatorio } from "./serializarRelatorio";

export class BuscarRelatorioPublico implements CasoDeUso<{ token: string }, RelatorioSerializado> {
  private constructor(
    private readonly relatorioGateway: RelatorioGateway,
    private readonly serializador: SerializadorRelatorio,
  ) {}

  public static criar(relatorioGateway: RelatorioGateway, serializador: SerializadorRelatorio) {
    return new BuscarRelatorioPublico(relatorioGateway, serializador);
  }

  public async executar({ token }: { token: string }): Promise<RelatorioSerializado> {
    const item = await this.relatorioGateway.buscarPorTokenCompartilhamento(tokenHash(token));
    if (!item) {
      throw ErroPersonalizado.criar({
        mensagem: "Este compartilhamento não existe ou foi revogado.",
        status: StatusErro.erroNaoEncontrado,
      });
    }
    return this.serializador.comFotosAssinadas(item);
  }
}
