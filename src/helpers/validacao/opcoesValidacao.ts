import { z } from "zod";

export type OpcoesValidacao = {
  /** Mensagem fixa; quando ausente usa a primeira mensagem do schema. */
  mensagem?: string;
  /** Inclui `erros` (fieldErrors do Zod) no corpo do 400. */
  detalharErros?: boolean;
};

export function corpoErroValidacao(error: z.ZodError, opcoes: OpcoesValidacao) {
  const mensagem = opcoes.mensagem ?? error.issues[0]?.message ?? "Dados inválidos.";
  return opcoes.detalharErros
    ? { mensagem, erros: z.flattenError(error).fieldErrors }
    : { mensagem };
}
