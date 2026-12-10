import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";
import type { CasoDeUso } from "../casoDeUso";
import type { GerarSessao } from "./gerarSessao";
import type { LoginUsuarioOutputDto } from "./loginUsuario";
import { MENSAGEM_AGUARDANDO_VALIDACAO, MENSAGEM_SESSAO_INVALIDA } from "./mensagens";

export type RenovarSessaoInputDto = { refreshToken: string };

export class RenovarSessao implements CasoDeUso<RenovarSessaoInputDto, LoginUsuarioOutputDto> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly gerarSessao: GerarSessao,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, gerarSessao: GerarSessao) {
    return new RenovarSessao(usuarioGateway, gerarSessao);
  }

  public async executar({ refreshToken }: RenovarSessaoInputDto): Promise<LoginUsuarioOutputDto> {
    const usuario = await this.usuarioGateway.buscarPorRefreshHash(tokenHash(refreshToken));
    if (!usuario) {
      throw ErroPersonalizado.criar({ mensagem: MENSAGEM_SESSAO_INVALIDA, status: StatusErro.erroNaoAutorizado });
    }
    if (!usuarioAtivo(perfilUsuario(usuario))) {
      throw ErroPersonalizado.criar({ mensagem: MENSAGEM_AGUARDANDO_VALIDACAO, status: StatusErro.erroProibido });
    }

    const sessao = await this.gerarSessao.executar(usuario);
    return { ...sessao, usuario: usuarioPublico(usuario) };
  }
}
