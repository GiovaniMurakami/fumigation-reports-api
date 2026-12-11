import { ErroIntegracaoEstoque } from "../../dominio/gateway/estoqueGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";

/** Status do estoque repassados ao cliente (erros de dados); o resto vira 502. */
const MENSAGENS_ESTOQUE: Record<number, string> = {
  400: "Verifique lotes, produto e quantidades.",
  404: "Lote ou produto não encontrado no estoque.",
  409: "Saldo insuficiente ou lote indisponível no estoque.",
  422: "Verifique lotes, produto e quantidades.",
};

/** Resposta fixa ao cliente; o detalhe vindo do estoque fica só no log. */
export function respostaErroEstoque(status: number | undefined, mensagemPadrao: string) {
  const detalhe = status ? MENSAGENS_ESTOQUE[status] : undefined;
  return detalhe
    ? { status: status as number, mensagem: `${mensagemPadrao} ${detalhe}` }
    : { status: StatusErro.erroGateway as number, mensagem: mensagemPadrao };
}

/** Converte falhas da integração de estoque em resposta HTTP sem expor a mensagem do serviço. */
export function erroEstoque(error: unknown, mensagemPadrao: string, extra?: Record<string, unknown>) {
  console.error("Falha na integração de estoque:", error);
  const status = error instanceof ErroIntegracaoEstoque ? error.status : undefined;
  return ErroPersonalizado.criar({ ...respostaErroEstoque(status, mensagemPadrao), extra });
}
