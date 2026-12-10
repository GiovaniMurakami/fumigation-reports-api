import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";
import { sincronizarItens, type ItensCadastroOutputDto } from "./itensCadastro";

export type SalvarFuncionariosInputDto = { nomes: string[] };

/** Substitui a lista: nomes ausentes são inativados, novos são criados. */
export class SalvarFuncionarios implements CasoDeUso<SalvarFuncionariosInputDto, ItensCadastroOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new SalvarFuncionarios(cadastroGateway);
  }

  public executar({ nomes }: SalvarFuncionariosInputDto): Promise<ItensCadastroOutputDto> {
    return sincronizarItens(this.cadastroGateway, "funcionario", nomes);
  }
}
