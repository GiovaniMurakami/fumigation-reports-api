import type { PacoteCompartilhamento } from "../../../dominio/entidade/pacoteCompartilhamento";
import type { PacoteGateway } from "../../../dominio/gateway/pacoteGateway";
import { BaseDynamoRepositorio } from "./baseDynamoRepositorio";

export class PacoteDynamoRepositorio extends BaseDynamoRepositorio implements PacoteGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new PacoteDynamoRepositorio();
  }

  public buscarPorId(id: string) {
    return this.buscarDoc<PacoteCompartilhamento>("pacote_compartilhamento", id);
  }

  public async buscarPorTokenHash(hash: string) {
    const pacotes = await this.buscarDocsPorToken<PacoteCompartilhamento>("pacote_compartilhamento", `PACOTE#${hash}`);
    return pacotes.find((item) => item.ativo && (item.tokenHash === hash || item.tokenHashLegado === hash)) || null;
  }

  public salvar(pacote: PacoteCompartilhamento) {
    return this.salvarDoc("pacote_compartilhamento", pacote);
  }
}
