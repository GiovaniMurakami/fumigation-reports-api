import type { Usuario, UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import type { CasoDeUso } from "../casoDeUso";

export type ListarUsuariosOutputDto = { itens: UsuarioPublico[] };

export const maisRecentesPrimeiro = (a: Usuario, b: Usuario) =>
  new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime();

export class ListarUsuarios implements CasoDeUso<void, ListarUsuariosOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ListarUsuarios(usuarioGateway);
  }

  public async executar(): Promise<ListarUsuariosOutputDto> {
    const usuarios = (await this.usuarioGateway.listar()).sort(maisRecentesPrimeiro);
    return { itens: usuarios.map(usuarioPublico) };
  }
}
