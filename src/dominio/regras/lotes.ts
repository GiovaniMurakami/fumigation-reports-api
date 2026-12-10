import type { LoteQuantidade } from "../entidade/relatorio";

export const normalizarLote = (lote: string) => lote.trim().toUpperCase();

export function normalizarLotesQuantidades(linhas: LoteQuantidade[]): LoteQuantidade[] {
  return linhas.map((linha) => ({
    lote: normalizarLote(linha.lote),
    quantidade: linha.quantidade.trim(),
  }));
}

/** Une listas de lotes normalizando, sem vazios e sem repetição (mantém a ordem). */
export function consolidarLotes(...grupos: string[][]) {
  return [...new Set(grupos.flat().map(normalizarLote).filter(Boolean))];
}
