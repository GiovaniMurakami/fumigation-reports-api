import type { Empresa, EmpresaPublica } from "../entidade/empresa";
import { limparLista } from "../../helpers/texto";

export type DadosEmpresa = {
  nome: string;
  unidades?: string[];
  areasSetores?: string[];
  notificacoesEmail?: Record<string, string[]>;
};

export function normalizarNotificacoesEmail(mapa: Record<string, string[]> | undefined) {
  const saida: Record<string, string[]> = {};
  for (const [tipo, emails] of Object.entries(mapa || {})) {
    const chave = String(tipo || "").trim();
    if (!chave) continue;
    const limpos = [...new Set((emails || []).map((email) => String(email).trim().toLowerCase()).filter(Boolean))];
    if (limpos.length) saida[chave] = limpos;
  }
  return saida;
}

export function normalizarEmpresa(dados: DadosEmpresa, id: string): Empresa {
  return {
    id,
    nome: dados.nome.trim(),
    unidades: limparLista(dados.unidades || []),
    areasSetores: limparLista(dados.areasSetores || []),
    notificacoesEmail: normalizarNotificacoesEmail(dados.notificacoesEmail),
  };
}

export function empresaPublica(empresa: Empresa): EmpresaPublica {
  const { id, nome, unidades, areasSetores, notificacoesEmail, createdAt, updatedAt } = empresa;
  return {
    id,
    nome,
    unidades: unidades || [],
    areasSetores: areasSetores || [],
    notificacoesEmail: notificacoesEmail || {},
    createdAt,
    updatedAt,
  };
}
