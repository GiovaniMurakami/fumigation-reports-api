export type Empresa = {
  id: string;
  nome: string;
  unidades?: string[];
  areasSetores?: string[];
  /** Destinatários SES por tipo de controle (chave = tipoControle). */
  notificacoesEmail?: Record<string, string[]>;
  createdAt?: string;
  updatedAt?: string;
};

export type EmpresaPublica = {
  id: string;
  nome: string;
  unidades: string[];
  areasSetores: string[];
  notificacoesEmail: Record<string, string[]>;
  createdAt?: string;
  updatedAt?: string;
};
