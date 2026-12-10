import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import type { CasoDeUso } from "../casoDeUso";
import { maisRecentesPrimeiro, type ListarUsuariosOutputDto } from "./listarUsuarios";

export class ListarUsuariosPendentes implements CasoDeUso<void, ListarUsuariosOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ListarUsuariosPendentes(usuarioGateway);
  }

  public async executar(): Promise<ListarUsuariosOutputDto> {
    const usuarios = (await this.usuarioGateway.listar())
      .filter((item) => item.status === "pendente")
      .sort(maisRecentesPrimeiro);
    return { itens: usuarios.map(usuarioPublico) };
  }
}
