import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioAdministravelPor, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import type { CasoDeUso } from "../casoDeUso";
import { maisRecentesPrimeiro, type ListarUsuariosInputDto, type ListarUsuariosOutputDto } from "./listarUsuarios";

export class ListarUsuariosPendentes implements CasoDeUso<ListarUsuariosInputDto, ListarUsuariosOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ListarUsuariosPendentes(usuarioGateway);
  }

  public async executar({ admin }: ListarUsuariosInputDto): Promise<ListarUsuariosOutputDto> {
    const usuarios = (await this.usuarioGateway.listar())
      .filter((item) => item.status === "pendente" && usuarioAdministravelPor(admin, item))
      .sort(maisRecentesPrimeiro);
    return { itens: usuarios.map(usuarioPublico) };
  }
}
