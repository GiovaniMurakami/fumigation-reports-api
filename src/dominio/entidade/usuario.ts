export type RoleUsuario = "admin" | "funcionario" | "leitor";

export type Usuario = {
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
  /** Access tokens com `iat` anterior são recusados. */
  senhaAlteradaEm?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

/** Visão normalizada do usuário usada nas regras de acesso. */
export type PerfilUsuario = {
  id: string;
  nome: string;
  email: string;
  role: string;
  status: string;
  empresas: string[];
  empresa: string;
  tiposControle: string[];
};

export type UsuarioPublico = {
  id: string;
  nome: string;
  email: string;
  role: string;
  status: string;
  empresa: string;
  empresas: string[];
  tiposControle: string[];
};
