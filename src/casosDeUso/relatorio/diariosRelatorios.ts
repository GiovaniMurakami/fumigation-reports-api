import type { RelatorioDoc } from "../../infra/dynamodb/tipos";
import { rotuloClienteRelatorio } from "./compartilharRelatorio";

const TIMEZONE = "America/Sao_Paulo";

export type ItemDiario = {
  id: string;
  numeroOs: string;
  cliente: string;
  dataTratamento: string | Date | null;
};

export type ClienteDiario = {
  cliente: string;
  total: number;
  itens: ItemDiario[];
};

export type DiaRelatorios = {
  dayKey: string;
  weekKey: string;
  label: string;
  inicio: string;
  fim: string;
  total: number;
  clientes: ClienteDiario[];
};

function dayKeySp(value: string | Date | null | undefined) {
  if (!value) return "sem-data";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "sem-data";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function dayLabelSp(value: string | Date | null | undefined) {
  if (!value) return "Sem data";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    dateStyle: "short",
  }).format(date);
}

function dataMs(value: string | Date | null | undefined) {
  if (!value) return 0;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

/** Agrupa carregamentos (ou lista já filtrada) por dia e cliente. */
export function montarDiasRelatorios(relatorios: RelatorioDoc[]): DiaRelatorios[] {
  const porDia = new Map<string, {
    dayKey: string;
    label: string;
    inicio: string;
    fim: string;
    maxMs: number;
    porCliente: Map<string, ItemDiario[]>;
  }>();

  for (const relatorio of relatorios) {
    const dayKey = dayKeySp(relatorio.dataTratamento);
    const cliente = rotuloClienteRelatorio(relatorio);
    const atual = porDia.get(dayKey) || {
      dayKey,
      label: dayLabelSp(relatorio.dataTratamento),
      inicio: dayKey === "sem-data" ? "" : dayKey,
      fim: dayKey === "sem-data" ? "" : dayKey,
      maxMs: 0,
      porCliente: new Map<string, ItemDiario[]>(),
    };
    const ms = dataMs(relatorio.dataTratamento);
    if (ms > atual.maxMs) atual.maxMs = ms;

    const itens = atual.porCliente.get(cliente) || [];
    if (!itens.some((item) => item.id === relatorio.id)) {
      itens.push({
        id: relatorio.id,
        numeroOs: String(relatorio.numeroOs || ""),
        cliente,
        dataTratamento: relatorio.dataTratamento || null,
      });
    }
    atual.porCliente.set(cliente, itens);
    porDia.set(dayKey, atual);
  }

  return [...porDia.values()]
    .map((dia) => {
      const clientes: ClienteDiario[] = [...dia.porCliente.entries()]
        .map(([cliente, itens]) => ({
          cliente,
          total: itens.length,
          itens: [...itens].sort((a, b) =>
            (a.numeroOs || a.id).localeCompare(b.numeroOs || b.id, "pt-BR"),
          ),
        }))
        .sort((a, b) => a.cliente.localeCompare(b.cliente, "pt-BR"));
      const total = clientes.reduce((sum, cliente) => sum + cliente.total, 0);
      return {
        dayKey: dia.dayKey,
        weekKey: `dia:${dia.dayKey}`,
        label: dia.label,
        inicio: dia.inicio,
        fim: dia.fim,
        total,
        clientes,
        maxMs: dia.maxMs,
      };
    })
    .sort((a, b) => b.maxMs - a.maxMs || b.dayKey.localeCompare(a.dayKey))
    .map(({ maxMs: _maxMs, ...dia }) => dia);
}
