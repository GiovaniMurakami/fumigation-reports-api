import { CADASTRO_GLOBAL_ID, type CadastroGlobal } from "../../dominio/entidade/cadastroGlobal";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";

export type CadastroGlobalOutputDto = { cadastro: CadastroGlobal };

export class BuscarCadastroGlobal implements CasoDeUso<void, CadastroGlobalOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new BuscarCadastroGlobal(cadastroGateway);
  }

  public async executar(): Promise<CadastroGlobalOutputDto> {
    const cadastro = await this.cadastroGateway.buscarCadastroGlobal();
    return { cadastro: cadastro || { id: CADASTRO_GLOBAL_ID, assinaturas: [] } };
  }
}
