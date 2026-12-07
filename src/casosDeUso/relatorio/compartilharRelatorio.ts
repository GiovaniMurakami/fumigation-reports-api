import crypto from "node:crypto";
import { tokenHash } from "../../helpers/token";
import type { RelatorioDoc } from "../../infra/dynamodb/tipos";

export function gerarTokenCompartilhamento() {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    compartilhamento: {
      tokenHash: tokenHash(token),
      ativo: true,
      criadoEm: new Date().toISOString(),
    } satisfies NonNullable<RelatorioDoc["compartilhamento"]>,
  };
}

export function urlPublicaCompartilhamento(token: string) {
  const base = (process.env.PUBLIC_APP_URL || "").replace(/\/$/, "");
  return base && token ? `${base}/compartilhado/${token}` : "";
}
