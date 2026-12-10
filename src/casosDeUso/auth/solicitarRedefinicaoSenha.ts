import type { EmailGateway } from "../../dominio/gateway/emailGateway";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo } from "../../dominio/regras/acessoRelatorios";
import { montarEmailRedefinirSenha, RESET_SENHA_HORAS } from "../../helpers/email/emailRedefinirSenha";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { gerarTokenSeguro, tokenHash } from "../../helpers/token";
import { urlRedefinirSenha } from "../../helpers/urlsPublicas";
import type { CasoDeUso } from "../casoDeUso";

export type SolicitarRedefinicaoSenhaInputDto = { email: string };

export const MENSAGEM_REDEFINICAO_GENERICA = "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.";

export function gerarTokenResetSenha() {
  const token = gerarTokenSeguro(32);
  return {
    token,
    hash: tokenHash(token),
    expiraEm: new Date(Date.now() + RESET_SENHA_HORAS * 60 * 60 * 1000).toISOString(),
  };
}

/** Resposta genérica para não revelar se o e-mail existe. */
export class SolicitarRedefinicaoSenha implements CasoDeUso<SolicitarRedefinicaoSenhaInputDto, { mensagem: string }> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly emailGateway: EmailGateway,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, emailGateway: EmailGateway) {
    return new SolicitarRedefinicaoSenha(usuarioGateway, emailGateway);
  }

  public async executar({ email }: SolicitarRedefinicaoSenhaInputDto) {
    const usuario = await this.usuarioGateway.buscarPorEmail(email.toLowerCase());

    if (usuario && usuarioAtivo(perfilUsuario(usuario))) {
      const reset = gerarTokenResetSenha();
      await this.usuarioGateway.salvar({
        ...usuario,
        resetSenhaHash: reset.hash,
        resetSenhaExpiraEm: reset.expiraEm,
      });
      const conteudo = montarEmailRedefinirSenha(usuario.nome || "", urlRedefinirSenha(reset.token));
      try {
        await this.emailGateway.enviar({ para: [usuario.email], ...conteudo });
      } catch (err) {
        console.error("Falha ao enviar e-mail de redefinição:", err);
        throw ErroPersonalizado.criar({
          mensagem: "Não foi possível enviar o e-mail agora. Tente novamente.",
          status: StatusErro.erroGateway,
        });
      }
    }

    return { mensagem: MENSAGEM_REDEFINICAO_GENERICA };
  }
}
