import bcrypt from "bcryptjs";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";
import type { CasoDeUso } from "../casoDeUso";
import { CUSTO_BCRYPT } from "./cadastrarUsuario";

export type RedefinirSenhaInputDto = { token: string; senha: string };

/** Troca a senha, invalida o link, encerra o refresh atual e invalida access tokens emitidos antes. */
export class RedefinirSenha implements CasoDeUso<RedefinirSenhaInputDto, { mensagem: string }> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new RedefinirSenha(usuarioGateway);
  }

  public async executar({ token, senha }: RedefinirSenhaInputDto) {
    const usuario = await this.usuarioGateway.buscarPorResetHash(tokenHash(token));
    if (!usuario) {
      throw ErroPersonalizado.criar({
        mensagem: "Link inválido ou expirado. Solicite uma nova redefinição.",
        status: StatusErro.erroParametro,
      });
    }

    await this.usuarioGateway.salvar({
      ...usuario,
      senhaHash: await bcrypt.hash(senha, CUSTO_BCRYPT),
      resetSenhaHash: "",
      resetSenhaExpiraEm: null,
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
      senhaAlteradaEm: new Date().toISOString(),
    });

    return { mensagem: "Senha atualizada. Você já pode entrar." };
  }
}
