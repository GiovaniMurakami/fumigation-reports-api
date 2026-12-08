import crypto from "node:crypto";
import { tokenHash } from "../../helpers/token";
import type { RelatorioDoc } from "../../infra/dynamodb/tipos";
import { normalizarTipoControlePasta } from "./pastasRelatorios";

export function gerarTokenCompartilhamento() {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    compartilhamento: {
      token,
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

export function urlPublicaPacote(token: string) {
  const base = (process.env.PUBLIC_APP_URL || "").replace(/\/$/, "");
  return base && token ? `${base}/pacote/${token}` : "";
}

/** Reutiliza token ativo; só gera novo se estiver inativo/ausente. */
export function obterOuCriarCompartilhamento(item: RelatorioDoc) {
  const atual = item.compartilhamento;
  if (atual?.ativo && atual.token && atual.tokenHash) {
    return {
      token: atual.token,
      compartilhamento: atual,
      criado: false as const,
    };
  }
  const gerado = gerarTokenCompartilhamento();
  return {
    token: gerado.token,
    compartilhamento: gerado.compartilhamento,
    criado: true as const,
  };
}

export function revogarCompartilhamento(item: RelatorioDoc) {
  return {
    ...(item.compartilhamento || {}),
    ativo: false,
    token: null,
    tokenHash: null,
  } satisfies NonNullable<RelatorioDoc["compartilhamento"]>;
}

export function idPacoteSemanal(weekKey: string, tipoControle: string) {
  const tipo = normalizarTipoControlePasta(tipoControle)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "tipo";
  const semana = String(weekKey || "sem-data").trim() || "sem-data";
  return `pacote:${semana}:${tipo}`;
}
