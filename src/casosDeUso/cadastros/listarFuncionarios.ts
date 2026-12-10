import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";
import { listarItensAtivos, type ItensCadastroOutputDto } from "./itensCadastro";

export class ListarFuncionarios implements CasoDeUso<void, ItensCadastroOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new ListarFuncionarios(cadastroGateway);
  }

  public executar(): Promise<ItensCadastroOutputDto> {
    return listarItensAtivos(this.cadastroGateway, "funcionario");
  }
}
