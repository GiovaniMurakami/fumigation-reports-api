import type { PerfilUsuario } from "../dominio/entidade/usuario";

declare global {
  namespace Express {
    interface Request {
      usuarioId?: string;
      /** `iat` do access token (segundos). */
      tokenEmitidoEm?: number;
      /** Perfil normalizado do usuário ativo (definido por exigirUsuarioAtivo). */
      usuario?: PerfilUsuario;
    }
  }
}

export {};
