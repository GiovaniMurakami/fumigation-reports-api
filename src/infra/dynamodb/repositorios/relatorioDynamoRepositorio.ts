import type { Relatorio } from "../../../dominio/entidade/relatorio";
import type { RelatorioGateway } from "../../../dominio/gateway/relatorioGateway";
import { BaseDynamoRepositorio } from "./baseDynamoRepositorio";

export class RelatorioDynamoRepositorio extends BaseDynamoRepositorio implements RelatorioGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new RelatorioDynamoRepositorio();
  }

  public listar() {
    return this.listarDocs<Relatorio>("relatorio");
  }

  public buscarPorId(id: string) {
    return this.buscarDoc<Relatorio>("relatorio", id);
  }

  public async buscarPorTokenCompartilhamento(hash: string) {
    const relatorios = await this.buscarDocsPorToken<Relatorio>("relatorio", `SHARE#${hash}`);
    return relatorios.find((item) =>
      !item.excluidoEm
      && item.compartilhamento?.ativo
      && (item.compartilhamento.tokenHash === hash || item.compartilhamento.tokenHashLegado === hash),
    ) || null;
  }

  public salvar(relatorio: Relatorio) {
    return this.salvarDoc("relatorio", relatorio);
  }

  public excluir(id: string) {
    return this.excluirDoc("relatorio", id);
  }
}
