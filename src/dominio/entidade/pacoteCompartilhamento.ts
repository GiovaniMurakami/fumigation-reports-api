export type PacoteCompartilhamento = {
  id: string;
  weekKey: string;
  inicio: string;
  fim: string;
  tipoControle: string;
  /** Quando o pacote é agrupado por cliente (aba por dia / filtros). */
  cliente?: string;
  relatorioIds: string[];
  /** Só em pacotes legados; links novos são derivados de `versao`. */
  token?: string | null;
  tokenHash: string | null;
  tokenHashLegado?: string | null;
  versao?: number;
  ativo: boolean;
  /** Escopo (empresas + tipos) de quem criou; pacotes legados não têm. */
  escopo?: string;
  empresas?: string[];
  tiposControleEscopo?: string[];
  criadoEm?: string;
  criadoPor?: string;
  atualizadoPor?: string;
  createdAt?: string;
  updatedAt?: string;
};
