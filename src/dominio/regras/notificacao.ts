import type { Empresa } from "../entidade/empresa";
import { normalizarTipoControle } from "./tiposControle";

export function destinatariosPorTipo(
  notificacoesEmail: Record<string, string[]> | undefined,
  tipoControle: string | undefined,
) {
  if (!notificacoesEmail) return [];
  const tipo = normalizarTipoControle(tipoControle);
  const direto = notificacoesEmail[tipo] || notificacoesEmail[String(tipoControle || "").trim()] || [];
  return [...new Set(direto.map((email) => email.trim().toLowerCase()).filter(Boolean))];
}

export function empresaPorNome<T extends Pick<Empresa, "nome">>(empresas: T[], nome: string) {
  const alvo = nome.trim().toLowerCase();
  return empresas.find((empresa) => empresa.nome.trim().toLowerCase() === alvo) || null;
}
