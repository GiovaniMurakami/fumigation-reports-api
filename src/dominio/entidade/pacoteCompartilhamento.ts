export type PacoteCompartilhamento = {
  id: string;
  weekKey: string;
  inicio: string;
  fim: string;
  tipoControle: string;
  /** Quando o pacote é agrupado por cliente (aba por dia / filtros). */
  cliente?: string;
  relatorioIds: string[];
  token: string;
  tokenHash: string;
  ativo: boolean;
  criadoEm?: string;
  criadoPor?: string;
  createdAt?: string;
  updatedAt?: string;
};
