import type { EstoqueGateway } from "../../dominio/gateway/estoqueGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export type ConsultarEstoqueDisponivelInputDto = {
  lote?: string;
  authorization: string;
};

/** Repassa a resposta do estoque; erros do estoque mantêm o status de origem. */
export class ConsultarEstoqueDisponivel implements CasoDeUso<ConsultarEstoqueDisponivelInputDto, unknown> {
  private constructor(private readonly estoqueGateway: EstoqueGateway) {}

  public static criar(estoqueGateway: EstoqueGateway) {
    return new ConsultarEstoqueDisponivel(estoqueGateway);
  }

  public async executar(input: ConsultarEstoqueDisponivelInputDto): Promise<unknown> {
    let erroEstoque: ErroPersonalizado | null = null;
    try {
      const consulta = await this.estoqueGateway.consultarDisponivel(input);
      if (!consulta.configurado) {
        return { itens: [], mensagem: "Integração de estoque não configurada." };
      }
      if (consulta.ok) return consulta.data;
      const { mensagem } = consulta.data as { mensagem?: string };
      erroEstoque = ErroPersonalizado.criar({
        mensagem: mensagem || "Falha ao consultar estoque.",
        status: consulta.status,
      });
    } catch (error) {
      console.error(error);
      throw ErroPersonalizado.criar({ mensagem: "Estoque indisponível no momento.", status: StatusErro.erroGateway });
    }
    throw erroEstoque;
  }
}
