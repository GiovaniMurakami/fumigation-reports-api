import type { Usuario } from "../entidade/usuario";

export interface UsuarioGateway {
  buscarPorId(id: string): Promise<Usuario | null>;
  buscarPorEmail(email: string): Promise<Usuario | null>;
  /** Usuário com refresh token ativo (não expirado) para o hash informado. */
  buscarPorRefreshHash(hash: string): Promise<Usuario | null>;
  /** Usuário com token de redefinição de senha ativo para o hash informado. */
  buscarPorResetHash(hash: string): Promise<Usuario | null>;
  listar(): Promise<Usuario[]>;
  contar(): Promise<number>;
  salvar(usuario: Usuario): Promise<Usuario>;
  excluir(id: string): Promise<void>;
  limparRefreshPorHash(hash: string): Promise<void>;
}
