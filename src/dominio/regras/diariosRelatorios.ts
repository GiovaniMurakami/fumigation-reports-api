import type { Relatorio } from "../entidade/relatorio";
import { rotuloClienteRelatorio } from "./compartilhamento";
import { dataMs, formatarDataSp, rotuloDataSp } from "./datas";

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

/** Agrupa carregamentos (ou lista já filtrada) por dia e cliente. */
export function montarDiasRelatorios(relatorios: Relatorio[]): DiaRelatorios[] {
  const porDia = new Map<string, {
    dayKey: string;
    label: string;
    inicio: string;
    fim: string;
    maxMs: number;
    porCliente: Map<string, ItemDiario[]>;
  }>();

  for (const relatorio of relatorios) {
    const dayKey = formatarDataSp(relatorio.dataTratamento) || "sem-data";
    const cliente = rotuloClienteRelatorio(relatorio);
    const atual = porDia.get(dayKey) || {
      dayKey,
      label: rotuloDataSp(relatorio.dataTratamento),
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
