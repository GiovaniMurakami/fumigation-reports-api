import type { EmailGateway } from "../../dominio/gateway/emailGateway";
import type { LimiteTentativasGateway } from "../../dominio/gateway/limiteTentativasGateway";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo } from "../../dominio/regras/acessoRelatorios";
import { erroMuitasTentativas, LIMITES, registrarTentativa } from "../../dominio/regras/limiteTentativas";
import { montarEmailRedefinirSenha, RESET_SENHA_HORAS } from "../../helpers/email/emailRedefinirSenha";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { gerarTokenSeguro, tokenHash } from "../../helpers/token";
import { urlRedefinirSenha } from "../../helpers/urlsPublicas";
import type { CasoDeUso } from "../casoDeUso";

export type SolicitarRedefinicaoSenhaInputDto = { email: string; ip: string };

export const MENSAGEM_REDEFINICAO_GENERICA = "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.";

export function gerarTokenResetSenha() {
  const token = gerarTokenSeguro(32);
  return {
    token,
    hash: tokenHash(token),
    expiraEm: new Date(Date.now() + RESET_SENHA_HORAS * 60 * 60 * 1000).toISOString(),
  };
}

/**
 * Resposta genérica para não revelar se o e-mail existe. Dentro do intervalo por e-mail
 * a resposta é a mesma, mas nenhum novo link é enviado.
 */
export class SolicitarRedefinicaoSenha implements CasoDeUso<SolicitarRedefinicaoSenhaInputDto, { mensagem: string }> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly emailGateway: EmailGateway,
    private readonly limiteTentativas: LimiteTentativasGateway,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, emailGateway: EmailGateway, limiteTentativas: LimiteTentativasGateway) {
    return new SolicitarRedefinicaoSenha(usuarioGateway, emailGateway, limiteTentativas);
  }

  public async executar({ email: emailInformado, ip }: SolicitarRedefinicaoSenhaInputDto) {
    if (await registrarTentativa(this.limiteTentativas, LIMITES.redefinicaoIp, ip)) {
      throw erroMuitasTentativas();
    }
    const email = emailInformado.toLowerCase();
    if (await registrarTentativa(this.limiteTentativas, LIMITES.redefinicaoEmail, email)) {
      return { mensagem: MENSAGEM_REDEFINICAO_GENERICA };
    }

    const usuario = await this.usuarioGateway.buscarPorEmail(email);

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
