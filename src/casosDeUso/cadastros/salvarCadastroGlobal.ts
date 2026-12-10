import { v4 as uuid } from "uuid";
import { CADASTRO_GLOBAL_ID } from "../../dominio/entidade/cadastroGlobal";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { DadosCadastroGlobal } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import type { CadastroGlobalOutputDto } from "./buscarCadastroGlobal";

export class SalvarCadastroGlobal implements CasoDeUso<DadosCadastroGlobal, CadastroGlobalOutputDto> {
  private constructor(private readonly cadastroGateway: CadastroGateway) {}

  public static criar(cadastroGateway: CadastroGateway) {
    return new SalvarCadastroGlobal(cadastroGateway);
  }

  public async executar(dados: DadosCadastroGlobal): Promise<CadastroGlobalOutputDto> {
    const cadastro = await this.cadastroGateway.salvarCadastroGlobal({
      id: CADASTRO_GLOBAL_ID,
      assinaturas: (dados.assinaturas || []).map((assinatura) => ({
        id: assinatura.id || uuid(),
        nome: assinatura.nome.trim(),
        cargo: assinatura.cargo?.trim() || "",
        url: assinatura.url,
        chave: assinatura.chave,
        contentType: assinatura.contentType,
      })),
    });
    return { cadastro };
  }
}
