import jwt from "jsonwebtoken";
import { obterJwtAlgorithm, obterJwtAudience, obterJwtIssuer, obterJwtSecret } from "./env";

export const DURACAO_TOKEN_ACESSO = "15m";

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
    issuer: obterJwtIssuer(),
    audience: obterJwtAudience(),
  });
}

/** Lança erro quando o token é inválido, expirado, de outro emissor/público ou usa outro algoritmo. */
export function verificarTokenAcesso(token: string) {
  return jwt.verify(token, obterJwtSecret(), {
    algorithms: [obterJwtAlgorithm()],
    issuer: obterJwtIssuer(),
    audience: obterJwtAudience(),
  }) as { id: string; iat?: number };
}
