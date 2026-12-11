import type { PerfilUsuario, Usuario, UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioAdministravelPor, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import type { CasoDeUso } from "../casoDeUso";

export type ListarUsuariosInputDto = { admin: PerfilUsuario };

export type ListarUsuariosOutputDto = { itens: UsuarioPublico[] };

export const maisRecentesPrimeiro = (a: Usuario, b: Usuario) =>
  new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime();

export class ListarUsuarios implements CasoDeUso<ListarUsuariosInputDto, ListarUsuariosOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ListarUsuarios(usuarioGateway);
  }

  public async executar({ admin }: ListarUsuariosInputDto): Promise<ListarUsuariosOutputDto> {
    const usuarios = (await this.usuarioGateway.listar())
      .filter((item) => usuarioAdministravelPor(admin, item))
      .sort(maisRecentesPrimeiro);
    return { itens: usuarios.map(usuarioPublico) };
  }
}
