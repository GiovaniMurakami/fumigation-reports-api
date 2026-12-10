import type { Relatorio } from "../entidade/relatorio";

export interface RelatorioGateway {
  /** Todos os relatórios, inclusive os marcados para exclusão. */
  listar(): Promise<Relatorio[]>;
  buscarPorId(id: string): Promise<Relatorio | null>;
  /** Relatório não excluído com compartilhamento ativo para o hash informado. */
  buscarPorTokenCompartilhamento(hash: string): Promise<Relatorio | null>;
  salvar(relatorio: Relatorio): Promise<Relatorio>;
  excluir(id: string): Promise<void>;
}
