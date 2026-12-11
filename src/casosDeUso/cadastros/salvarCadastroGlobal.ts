import { v4 as uuid } from "uuid";
import { CADASTRO_GLOBAL_ID } from "../../dominio/entidade/cadastroGlobal";
import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import type { DadosCadastroGlobal } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";
import { comAssinaturasAssinadas, type CadastroGlobalOutputDto } from "./buscarCadastroGlobal";

/** O front devolve a URL pré-assinada recebida; grava-se só a URL base do objeto. */
const semAssinatura = (url: string) => {
  try {
    const base = new URL(url);
    base.search = "";
    return base.toString();
  } catch {
    return url;
  }
};

export class SalvarCadastroGlobal implements CasoDeUso<DadosCadastroGlobal, CadastroGlobalOutputDto> {
  private constructor(
    private readonly cadastroGateway: CadastroGateway,
    private readonly armazenamento: ArmazenamentoGateway,
  ) {}

  public static criar(cadastroGateway: CadastroGateway, armazenamento: ArmazenamentoGateway) {
    return new SalvarCadastroGlobal(cadastroGateway, armazenamento);
  }

  public async executar(dados: DadosCadastroGlobal): Promise<CadastroGlobalOutputDto> {
    const cadastro = await this.cadastroGateway.salvarCadastroGlobal({
      id: CADASTRO_GLOBAL_ID,
      assinaturas: (dados.assinaturas || []).map((assinatura) => ({
        id: assinatura.id || uuid(),
        nome: assinatura.nome.trim(),
        cargo: assinatura.cargo?.trim() || "",
        url: semAssinatura(assinatura.url),
        chave: assinatura.chave,
        contentType: assinatura.contentType,
      })),
    });
    return { cadastro: await comAssinaturasAssinadas(cadastro, this.armazenamento) };
  }
}
