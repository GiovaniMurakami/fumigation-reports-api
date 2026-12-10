import { z } from "zod";
import { ErroPersonalizado } from "../error/ErroPersonalizado";
import { StatusErro } from "../error/statusErro";
import { corpoErroValidacao, OpcoesValidacao } from "./opcoesValidacao";

/** Validação dentro de casos de uso: lança 400 em vez de responder diretamente. */
export function validarDados<T extends z.ZodTypeAny>(schema: T, dados: unknown, opcoes: OpcoesValidacao = {}): z.infer<T> {
  const resultado = schema.safeParse(dados);
  if (!resultado.success) {
    const corpo = corpoErroValidacao(resultado.error, opcoes);
    throw ErroPersonalizado.criar({
      mensagem: corpo.mensagem,
      status: StatusErro.erroParametro,
      erros: "erros" in corpo ? corpo.erros : undefined,
    });
  }
  return resultado.data;
}
