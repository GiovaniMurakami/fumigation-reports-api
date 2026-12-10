import bcrypt from "bcryptjs";
import type { UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import type { GerarSessao, SessaoOutputDto } from "./gerarSessao";
import { MENSAGEM_AGUARDANDO_VALIDACAO } from "./mensagens";

export type LoginUsuarioInputDto = {
  email: string;
  senha: string;
};

export type LoginUsuarioOutputDto = SessaoOutputDto & { usuario: UsuarioPublico };

export class LoginUsuario implements CasoDeUso<LoginUsuarioInputDto, LoginUsuarioOutputDto> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly gerarSessao: GerarSessao,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, gerarSessao: GerarSessao) {
    return new LoginUsuario(usuarioGateway, gerarSessao);
  }

  public async executar(input: LoginUsuarioInputDto): Promise<LoginUsuarioOutputDto> {
    const usuario = await this.usuarioGateway.buscarPorEmail(input.email.toLowerCase());
    if (!usuario || !(await bcrypt.compare(input.senha, usuario.senhaHash))) {
      throw ErroPersonalizado.criar({ mensagem: "E-mail ou senha inválidos.", status: StatusErro.erroNaoAutorizado });
    }
    if (!usuarioAtivo(perfilUsuario(usuario))) {
      throw ErroPersonalizado.criar({ mensagem: MENSAGEM_AGUARDANDO_VALIDACAO, status: StatusErro.erroProibido });
    }

    const sessao = await this.gerarSessao.executar(usuario);
    return { ...sessao, usuario: usuarioPublico(usuario) };
  }
}
