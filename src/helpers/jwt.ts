import jwt from "jsonwebtoken";
import { obterJwtAlgorithm, obterJwtSecret } from "./env";

export const DURACAO_TOKEN_ACESSO = "8h";

export type PayloadTokenAcesso = {
  id: string;
  email: string;
  nome: string;
  role: string;
};

export function assinarTokenAcesso(payload: PayloadTokenAcesso) {
  return jwt.sign(payload, obterJwtSecret(), {
    algorithm: obterJwtAlgorithm(),
    expiresIn: DURACAO_TOKEN_ACESSO,
  });
}

/** Lança erro quando o token é inválido, expirado ou usa outro algoritmo. */
export function verificarTokenAcesso(token: string) {
  return jwt.verify(token, obterJwtSecret(), { algorithms: [obterJwtAlgorithm()] }) as { id: string };
}
