import type { EstoqueGateway } from "../../dominio/gateway/estoqueGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import { respostaErroEstoque } from "./erroEstoque";

export type ConsultarEstoqueDisponivelInputDto = {
  lote?: string;
  authorization: string;
};

/** Repassa a resposta do estoque; erros viram mensagens fixas (detalhes só no log). */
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
      console.error("Consulta de estoque recusada:", consulta.status, consulta.data);
      const resposta = consulta.status === 401 || consulta.status === 403
        ? { status: StatusErro.erroProibido as number, mensagem: "Sem permissão para consultar o estoque." }
        : respostaErroEstoque(consulta.status, "Falha ao consultar estoque.");
      erroEstoque = ErroPersonalizado.criar(resposta);
    } catch (error) {
      console.error(error);
      throw ErroPersonalizado.criar({ mensagem: "Estoque indisponível no momento.", status: StatusErro.erroGateway });
    }
    throw erroEstoque;
  }
}
