import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { adminRestrito, perfilUsuario, usuarioAdministravelPor } from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import { usuarioNaoEncontrado } from "./validarUsuario";

export type ExcluirUsuarioInputDto = { id: string; admin: PerfilUsuario };

export type ExcluirUsuarioOutputDto = { mensagem: string; id: string };

/** Excluir um pendente equivale a recusar o cadastro. */
export class ExcluirUsuario implements CasoDeUso<ExcluirUsuarioInputDto, ExcluirUsuarioOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ExcluirUsuario(usuarioGateway);
  }

  public async executar({ id, admin }: ExcluirUsuarioInputDto): Promise<ExcluirUsuarioOutputDto> {
    if (admin.id === id) {
      throw ErroPersonalizado.criar({ mensagem: "Você não pode excluir o próprio usuário.", status: StatusErro.erroProibido });
    }

    const usuario = await this.usuarioGateway.buscarPorId(id);
    if (!usuario || !usuarioAdministravelPor(admin, usuario)) throw usuarioNaoEncontrado();
    if (adminRestrito(admin) && perfilUsuario(usuario).role === "admin") {
      throw ErroPersonalizado.criar({
        mensagem: "Apenas administradores sem restrição de empresa podem excluir outros administradores.",
        status: StatusErro.erroProibido,
      });
    }

    await this.usuarioGateway.excluir(usuario.id);
    return {
      mensagem: usuario.status === "pendente" ? "Cadastro recusado e usuário excluído." : "Usuário excluído.",
      id,
    };
  }
}
