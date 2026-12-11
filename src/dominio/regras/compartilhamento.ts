import type { CompartilhamentoRelatorio, Relatorio } from "../entidade/relatorio";
import { derivarTokenCompartilhamento, tokenHash } from "../../helpers/token";
import { normalizarTipoControle } from "./tiposControle";

export const CLIENTE_PADRAO = "Sem cliente";

/** Escopo dos perfis sem restrição de empresa nem de tipo. */
export const ESCOPO_TODAS = "todas";

export type TipoCompartilhamento = "relatorio" | "pacote";

/** Campos de token comuns a relatórios e pacotes. `token` em claro só existe em itens legados. */
export type EstadoCompartilhamento = {
  ativo?: boolean;
  token?: string | null;
  tokenHash?: string | null;
  /** Hash do link anterior, aceito até a revogação. */
  tokenHashLegado?: string | null;
  versao?: number;
};

/** Token do link ativo ("" quando não dá para remontá-lo, ex.: chave de derivação trocada). */
export function tokenAtual(tipo: TipoCompartilhamento, id: string, estado?: EstadoCompartilhamento | null) {
  if (!estado?.ativo || !estado.tokenHash) return "";
  if (estado.versao) {
    const token = derivarTokenCompartilhamento(tipo, id, estado.versao);
    return tokenHash(token) === estado.tokenHash ? token : "";
  }
  if (estado.token && tokenHash(estado.token) === estado.tokenHash) return estado.token;
  return "";
}

/**
 * Reutiliza o link derivado ativo. Itens legados (token aleatório) ou com chave trocada passam a usar
 * o token derivado, mantendo o hash anterior válido em `tokenHashLegado`.
 */
export function resolverTokenCompartilhamento(tipo: TipoCompartilhamento, id: string, atual?: EstadoCompartilhamento | null) {
  const token = tokenAtual(tipo, id, atual);
  if (token && atual?.versao) {
    return {
      token,
      estado: { ativo: true, tokenHash: tokenHash(token), tokenHashLegado: atual.tokenHashLegado ?? null, versao: atual.versao },
      criado: false,
      salvar: false,
    };
  }
  const ativoAntes = Boolean(atual?.ativo && atual.tokenHash);
  const versao = atual?.versao || 1;
  const novo = derivarTokenCompartilhamento(tipo, id, versao);
  return {
    token: novo,
    estado: { ativo: true, tokenHash: tokenHash(novo), tokenHashLegado: ativoAntes ? atual?.tokenHash ?? null : null, versao },
    criado: !ativoAntes,
    salvar: true,
  };
}

/** Revogar invalida o hash atual e o legado; a nova versão faz o próximo link ser diferente. */
export function estadoRevogado(atual?: EstadoCompartilhamento | null) {
  return {
    ativo: false,
    tokenHash: null,
    tokenHashLegado: null,
    versao: (atual?.versao || 0) + 1,
  };
}

/** `salvar` indica que o compartilhamento mudou e precisa ser persistido. */
export function obterOuCriarCompartilhamento(item: Relatorio) {
  const atual = item.compartilhamento;
  const { token, estado, criado, salvar } = resolverTokenCompartilhamento("relatorio", item.id, atual);
  const compartilhamento: CompartilhamentoRelatorio = {
    ...estado,
    criadoEm: (!criado && atual?.criadoEm) || new Date().toISOString(),
  };
  return { token, compartilhamento, criado, salvar };
}

export function revogarCompartilhamento(item: Relatorio): CompartilhamentoRelatorio {
  const { token: _legado, ...atual } = item.compartilhamento || {};
  return { ...atual, ...estadoRevogado(atual) };
}

function slugPacote(valor: string, fallback = "item") {
  return String(valor || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || fallback;
}

/** Escopo de visibilidade do perfil: empresas + tipos de controle (ordenados) resumidos em hash. */
export function escopoPacote(perfil: { empresas: string[]; tiposControle: string[] }) {
  const empresas = [...new Set(perfil.empresas)].sort();
  const tiposControle = [...new Set(perfil.tiposControle)].sort();
  if (!empresas.length && !tiposControle.length) return ESCOPO_TODAS;
  return tokenHash(JSON.stringify({ empresas, tiposControle })).slice(0, 24);
}

export function idPacoteSemanal(weekKey: string, tipoControle: string) {
  const tipo = slugPacote(normalizarTipoControle(tipoControle), "tipo");
  const semana = String(weekKey || "sem-data").trim() || "sem-data";
  return `pacote:${semana}:${tipo}`;
}

/** ID estável para pacote por semana/dia + tipo e/ou cliente; sem `escopo` é o formato legado. */
export function idPacoteCompartilhamento(
  weekKey: string,
  opts: { tipoControle?: string; cliente?: string } = {},
  escopo?: string,
) {
  const semana = String(weekKey || "sem-data").trim() || "sem-data";
  const tipo = String(opts.tipoControle || "").trim();
  const cliente = String(opts.cliente || "").trim();
  let id: string;
  if (tipo && cliente) {
    id = `pacote:${semana}:${slugPacote(normalizarTipoControle(tipo), "tipo")}:cliente:${slugPacote(cliente, "cliente")}`;
  } else if (cliente) {
    id = `pacote:${semana}:cliente:${slugPacote(cliente, "cliente")}`;
  } else {
    id = idPacoteSemanal(semana, tipo || "tipo");
  }
  return escopo ? `${id}:escopo:${escopo}` : id;
}

export function rotuloClienteRelatorio(relatorio: { cliente?: unknown }) {
  const nome = String(relatorio.cliente || "").trim();
  return nome || CLIENTE_PADRAO;
}
