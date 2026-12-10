import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";
import { sincronizarItens, type ItensCadastroOutputDto } from "./itensCadastro";

export type SalvarClientesInputDto = { nomes: string[] };

/** Substitui a lista: nomes ausentes são inativados, novos são criados. */
export class SalvarClientes implements CasoDeUso<SalvarClientesInputDto, ItensCadastroOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new SalvarClientes(cadastroGateway);
  }

  public executar({ nomes }: SalvarClientesInputDto): Promise<ItensCadastroOutputDto> {
    return sincronizarItens(this.cadastroGateway, "cliente", nomes);
  }
}
