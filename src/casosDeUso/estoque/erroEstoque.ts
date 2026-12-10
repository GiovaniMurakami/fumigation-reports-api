import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";

/** Converte falhas da integração de estoque em resposta HTTP (status do estoque ou 502). */
export function erroEstoque(error: unknown, mensagemPadrao: string, extra?: Record<string, unknown>) {
  const { status, message } = (error ?? {}) as { status?: number; message?: string };
  return ErroPersonalizado.criar({
    status: status || StatusErro.erroGateway,
    mensagem: message || mensagemPadrao,
    extra,
  });
}
