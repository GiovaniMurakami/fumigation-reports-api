import type { PerfilUsuario } from "../dominio/entidade/usuario";

declare global {
  namespace Express {
    interface Request {
      usuarioId?: string;
      /** Perfil normalizado do usuário ativo (definido por exigirUsuarioAtivo). */
      usuario?: PerfilUsuario;
    }
  }
}

export {};
