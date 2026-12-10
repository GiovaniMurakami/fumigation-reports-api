import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export type ExcluirUsuarioInputDto = { id: string; adminId: string };

export type ExcluirUsuarioOutputDto = { mensagem: string; id: string };

/** Excluir um pendente equivale a recusar o cadastro. */
export class ExcluirUsuario implements CasoDeUso<ExcluirUsuarioInputDto, ExcluirUsuarioOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ExcluirUsuario(usuarioGateway);
  }

  public async executar({ id, adminId }: ExcluirUsuarioInputDto): Promise<ExcluirUsuarioOutputDto> {
    if (adminId === id) {
      throw ErroPersonalizado.criar({ mensagem: "Você não pode excluir o próprio usuário.", status: StatusErro.erroParametro });
    }

    const usuario = await this.usuarioGateway.buscarPorId(id);
    if (!usuario) throw ErroPersonalizado.criar({ mensagem: "Usuário não encontrado.", status: StatusErro.erroNaoEncontrado });

    await this.usuarioGateway.excluir(usuario.id);
    return {
      mensagem: usuario.status === "pendente" ? "Cadastro recusado e usuário excluído." : "Usuário excluído.",
      id,
    };
  }
}
