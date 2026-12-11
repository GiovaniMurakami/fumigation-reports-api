export type FotoRelatorio = {
  url: string;
  chave: string;
  nome: string;
  contentType: string;
};

export type LoteQuantidade = {
  lote: string;
  quantidade: string;
};

export type AssinaturaRelatorio = {
  id?: string;
  nome?: string;
  cargo?: string;
  url?: string;
  chave?: string;
  contentType?: string;
};

export type CompartilhamentoRelatorio = {
  /** Só em itens legados; links novos são derivados de `versao` (ver regras/compartilhamento). */
  token?: string | null;
  tokenHash?: string | null;
  tokenHashLegado?: string | null;
  versao?: number;
  ativo?: boolean;
  criadoEm?: string | Date | null;
};

export type Relatorio = {
  id: string;
  usuarioId: string;
  empresa: string;
  cliente?: string;
  produto?: string;
  quantidade?: string;
  placaVeiculo?: string;
  lotes?: string[];
  lotesQuantidades?: LoteQuantidade[];
  dataTratamento: string | Date;
  dataInicio?: string | Date | null;
  dataFim?: string | Date | null;
  formularioTitulo?: string;
  unidadeCliente?: string;
  areaSetor?: string;
  tipoControle?: string;
  numeroOs?: string;
  realizadoPor?: string;
  assinaturas?: AssinaturaRelatorio[];
  dados?: Record<string, unknown>;
  fotos?: FotoRelatorio[];
  compartilhamento?: CompartilhamentoRelatorio;
  /** Soft-delete: marcado agora; purge definitivo após excluirApos. */
  excluidoEm?: string | Date | null;
  excluirApos?: string | Date | null;
  createdAt?: string;
  updatedAt?: string;
};
