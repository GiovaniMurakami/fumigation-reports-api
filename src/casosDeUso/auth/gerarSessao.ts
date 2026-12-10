import type { Usuario } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario } from "../../dominio/regras/acessoRelatorios";
import { assinarTokenAcesso } from "../../helpers/jwt";
import { gerarTokenSeguro, tokenHash } from "../../helpers/token";
import type { CasoDeUso } from "../casoDeUso";

export const REFRESH_TOKEN_DIAS = 30;

export type SessaoOutputDto = {
  token: string;
  refreshToken: string;
  refreshTokenExpiraEm: Date;
};

/** Emite access token (JWT) e refresh token rotativo, persistindo só o hash do refresh. */
export class GerarSessao implements CasoDeUso<Usuario, SessaoOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new GerarSessao(usuarioGateway);
  }

  public async executar(usuario: Usuario): Promise<SessaoOutputDto> {
    const perfil = perfilUsuario(usuario);
    const token = assinarTokenAcesso({ id: perfil.id, email: perfil.email, nome: perfil.nome, role: perfil.role });
    const refreshToken = gerarTokenSeguro(48);
    const refreshTokenExpiraEm = new Date(Date.now() + REFRESH_TOKEN_DIAS * 24 * 60 * 60 * 1000);

    await this.usuarioGateway.salvar({
      ...usuario,
      refreshTokenHash: tokenHash(refreshToken),
      refreshTokenExpiraEm: refreshTokenExpiraEm.toISOString(),
    });

    return { token, refreshToken, refreshTokenExpiraEm };
  }
}
