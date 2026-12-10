import type { LoteQuantidade } from "../entidade/relatorio";

export type BaixaCarregamentoInput = {
  relatorioId: string;
  produto?: string;
  lotesQuantidades?: LoteQuantidade[];
  usuarioId?: string;
  usuarioNome?: string;
};

export type EstornoCarregamentoInput = {
  relatorioId: string;
  usuarioId?: string;
  usuarioNome?: string;
};

export type ResultadoIntegracaoEstoque = {
  ok: true;
  skipped: boolean;
  data: unknown;
};

export type ConsultaEstoqueDisponivel =
  | { configurado: false }
  | { configurado: true; ok: boolean; status: number; data: unknown };

/** Erro devolvido pela integração de estoque; `status` é o HTTP a repassar ao cliente. */
export class ErroIntegracaoEstoque extends Error {
  constructor(mensagem: string, public readonly status: number) {
    super(mensagem);
    Object.setPrototypeOf(this, ErroIntegracaoEstoque.prototype);
  }
}

export interface EstoqueGateway {
  baixarCarregamento(input: BaixaCarregamentoInput): Promise<ResultadoIntegracaoEstoque>;
  estornarCarregamento(input: EstornoCarregamentoInput): Promise<ResultadoIntegracaoEstoque>;
  consultarDisponivel(input: { lote?: string; authorization: string }): Promise<ConsultaEstoqueDisponivel>;
}
