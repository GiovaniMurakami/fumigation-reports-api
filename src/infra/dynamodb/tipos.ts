export type EntityTipo =
  | "usuario"
  | "empresa"
  | "cliente"
  | "funcionario"
  | "cadastro_global"
  | "os_counter"
  | "relatorio"
  | "pacote_compartilhamento";

export type UsuarioDoc = {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  role: string;
  status: string;
  empresa?: string;
  empresas?: string[];
  tiposControle?: string[];
  validadoPor?: string | null;
  validadoEm?: string | Date | null;
  refreshTokenHash?: string;
  refreshTokenExpiraEm?: string | Date | null;
  resetSenhaHash?: string;
  resetSenhaExpiraEm?: string | Date | null;
  createdAt?: string;
  updatedAt?: string;
};

export type EmpresaDoc = {
  id: string;
  nome: string;
  unidades?: string[];
  areasSetores?: string[];
  /** Destinatários SES por tipo de controle (chave = tipoControle). */
  notificacoesEmail?: Record<string, string[]>;
  createdAt?: string;
  updatedAt?: string;
};

export type ClienteDoc = {
  id: string;
  nome: string;
  ativo?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type FuncionarioDoc = {
  id: string;
  nome: string;
  ativo?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type CadastroGlobalDoc = {
  id: string;
  assinaturas?: Array<{
    id: string;
    nome: string;
    cargo?: string;
    url: string;
    chave: string;
    contentType: string;
  }>;
  createdAt?: string;
  updatedAt?: string;
};

export type OsCounterDoc = {
  id?: string;
  dataKey: string;
  dataOs?: string;
  empresa?: string;
  seq: number;
  ultimoRelatorioId?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type RelatorioDoc = {
  id: string;
  usuarioId: string;
  empresa: string;
  cliente?: string;
  produto?: string;
  quantidade?: string;
  placaVeiculo?: string;
  lotes?: string[];
  lotesQuantidades?: Array<{ lote: string; quantidade: string }>;
  dataTratamento: string | Date;
  dataInicio?: string | Date | null;
  dataFim?: string | Date | null;
  formularioTitulo?: string;
  unidadeCliente?: string;
  areaSetor?: string;
  tipoControle?: string;
  numeroOs?: string;
  realizadoPor?: string;
  assinaturas?: unknown[];
  dados?: Record<string, unknown>;
  fotos?: Array<{ url: string; chave: string; nome: string; contentType: string }>;
  compartilhamento?: {
    token?: string | null;
    tokenHash?: string | null;
    ativo?: boolean;
    criadoEm?: string | Date | null;
  };
  /** Soft-delete: marcado agora; purge definitivo após excluirApos. */
  excluidoEm?: string | Date | null;
  excluirApos?: string | Date | null;
  createdAt?: string;
  updatedAt?: string;
};

export type PacoteCompartilhamentoDoc = {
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
