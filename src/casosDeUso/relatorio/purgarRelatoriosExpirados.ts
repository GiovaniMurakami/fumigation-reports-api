import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { devePurgarRelatorio } from "../../dominio/regras/exclusaoRelatorio";
import type { CasoDeUso } from "../casoDeUso";

export type PurgarRelatoriosExpiradosOutputDto = {
  analisados: number;
  removidos: number;
  ids: string[];
};

/** Remove definitivamente relatórios cujo prazo de standby já passou. */
export class PurgarRelatoriosExpirados implements CasoDeUso<{ agora?: Date }, PurgarRelatoriosExpiradosOutputDto> {
  private constructor(private readonly relatorioGateway: RelatorioGateway) {}

  public static criar(relatorioGateway: RelatorioGateway) {
    return new PurgarRelatoriosExpirados(relatorioGateway);
  }

  public async executar({ agora = new Date() }: { agora?: Date } = {}): Promise<PurgarRelatoriosExpiradosOutputDto> {
    const todos = await this.relatorioGateway.listar();
    const alvos = todos.filter((item) => devePurgarRelatorio(item, agora));
    let removidos = 0;

    for (const item of alvos) {
      await this.relatorioGateway.excluir(item.id);
      removidos += 1;
    }

    return { analisados: todos.length, removidos, ids: alvos.map((item) => item.id) };
  }
}
