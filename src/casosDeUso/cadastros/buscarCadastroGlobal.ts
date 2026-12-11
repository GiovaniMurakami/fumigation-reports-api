import { CADASTRO_GLOBAL_ID, type CadastroGlobal } from "../../dominio/entidade/cadastroGlobal";
import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { CasoDeUso } from "../casoDeUso";

export type CadastroGlobalOutputDto = { cadastro: CadastroGlobal };

/** Prévias das assinaturas passam pelo proxy de imagens, que só aceita URLs pré-assinadas. */
export async function comAssinaturasAssinadas(cadastro: CadastroGlobal, armazenamento: ArmazenamentoGateway): Promise<CadastroGlobal> {
  if (!armazenamento.configurado()) return cadastro;
  return {
    ...cadastro,
    assinaturas: await Promise.all((cadastro.assinaturas || []).map(async (assinatura) => ({
      ...assinatura,
      url: (assinatura.chave && await armazenamento.assinarUrl(assinatura.chave)) || assinatura.url,
    }))),
  };
}

export class BuscarCadastroGlobal implements CasoDeUso<void, CadastroGlobalOutputDto> {
  private constructor(
    private readonly cadastroGateway: CadastroGateway,
    private readonly armazenamento: ArmazenamentoGateway,
  ) {}

  public static criar(cadastroGateway: CadastroGateway, armazenamento: ArmazenamentoGateway) {
    return new BuscarCadastroGlobal(cadastroGateway, armazenamento);
  }

  public async executar(): Promise<CadastroGlobalOutputDto> {
    const cadastro = await this.cadastroGateway.buscarCadastroGlobal();
    return { cadastro: await comAssinaturasAssinadas(cadastro || { id: CADASTRO_GLOBAL_ID, assinaturas: [] }, this.armazenamento) };
  }
}
