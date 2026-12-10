import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";
import { listarItensAtivos, type ItensCadastroOutputDto } from "./itensCadastro";

export class ListarClientes implements CasoDeUso<void, ItensCadastroOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new ListarClientes(cadastroGateway);
  }

  public executar(): Promise<ItensCadastroOutputDto> {
    return listarItensAtivos(this.cadastroGateway, "cliente");
  }
}
