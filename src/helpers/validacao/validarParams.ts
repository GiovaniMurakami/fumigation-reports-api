import { z } from "zod";
import { Response } from "express";
import { corpoErroValidacao, OpcoesValidacao } from "./opcoesValidacao";

export function validarParams<T extends z.ZodTypeAny>(
  schema: T,
  params: unknown,
  response: Response,
  opcoes: OpcoesValidacao = {},
): z.infer<T> | null {
  const resultado = schema.safeParse(params);
  if (!resultado.success) {
    response.status(400).json(corpoErroValidacao(resultado.error, opcoes));
    return null;
  }
  return resultado.data;
}
