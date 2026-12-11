import bcrypt from "bcryptjs";
import type { UsuarioPublico } from "../../dominio/entidade/usuario";
import type { LimiteTentativasGateway } from "../../dominio/gateway/limiteTentativasGateway";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import {
  erroMuitasTentativas,
  limiteAtingido,
  LIMITES,
  limparTentativas,
  registrarTentativa,
} from "../../dominio/regras/limiteTentativas";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import type { GerarSessao, SessaoOutputDto } from "./gerarSessao";
import { MENSAGEM_AGUARDANDO_VALIDACAO } from "./mensagens";

/** Hash bcrypt (custo 12) comparado quando o e-mail não existe, para o tempo de resposta não revelar cadastros. */
const HASH_FICTICIO = "$2a$12$wlRvJW0W.xt1BcUApPboKuNcSDNlquhP9DdZSTeIdLAYupMuwatS2";

export type LoginUsuarioInputDto = {
  email: string;
  senha: string;
  ip: string;
};

export type LoginUsuarioOutputDto = SessaoOutputDto & { usuario: UsuarioPublico };

export class LoginUsuario implements CasoDeUso<LoginUsuarioInputDto, LoginUsuarioOutputDto> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly gerarSessao: GerarSessao,
    private readonly limiteTentativas: LimiteTentativasGateway,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, gerarSessao: GerarSessao, limiteTentativas: LimiteTentativasGateway) {
    return new LoginUsuario(usuarioGateway, gerarSessao, limiteTentativas);
  }

  public async executar(input: LoginUsuarioInputDto): Promise<LoginUsuarioOutputDto> {
    const email = input.email.toLowerCase();
    if (
      await limiteAtingido(this.limiteTentativas, LIMITES.loginIp, input.ip)
      || await limiteAtingido(this.limiteTentativas, LIMITES.loginEmail, email)
    ) {
      throw erroMuitasTentativas();
    }

    const usuario = await this.usuarioGateway.buscarPorEmail(email);
    const senhaOk = await bcrypt.compare(input.senha, usuario?.senhaHash || HASH_FICTICIO);
    if (!usuario || !senhaOk) {
      await registrarTentativa(this.limiteTentativas, LIMITES.loginIp, input.ip);
      await registrarTentativa(this.limiteTentativas, LIMITES.loginEmail, email);
      throw ErroPersonalizado.criar({ mensagem: "E-mail ou senha inválidos.", status: StatusErro.erroNaoAutorizado });
    }
    if (!usuarioAtivo(perfilUsuario(usuario))) {
      throw ErroPersonalizado.criar({ mensagem: MENSAGEM_AGUARDANDO_VALIDACAO, status: StatusErro.erroProibido });
    }

    await limparTentativas(this.limiteTentativas, LIMITES.loginEmail, email);
    const sessao = await this.gerarSessao.executar(usuario);
    return { ...sessao, usuario: usuarioPublico(usuario) };
  }
}
