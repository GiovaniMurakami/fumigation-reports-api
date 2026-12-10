import type { Relatorio } from "../entidade/relatorio";
import { dataMs } from "./datas";
import { ordenarRelatorios } from "./filtrosRelatorios";
import { normalizarTipoControle } from "./tiposControle";

export type PastaAgregada = {
  tipoControle: string;
  total: number;
  latestDate: Date | string | null;
  coverChave?: string;
  coverUrl?: string;
};

/** Uma linha por tipo (grafia original), com capa do relatório mais recente. */
export function agregarPastasDeRelatorios(relatorios: Relatorio[]): PastaAgregada[] {
  const porTipo = new Map<string, Required<PastaAgregada>>();

  for (const relatorio of ordenarRelatorios(relatorios, "tratamento")) {
    const tipo = String(relatorio.tipoControle || "");
    const atual = porTipo.get(tipo);
    const foto = relatorio.fotos?.[0];
    if (!atual) {
      porTipo.set(tipo, {
        tipoControle: tipo,
        total: 1,
        latestDate: relatorio.dataTratamento || null,
        coverChave: foto?.chave || "",
        coverUrl: foto?.url || "",
      });
    } else {
      atual.total += 1;
    }
  }

  return [...porTipo.values()];
}

/** Une aliases (ex.: Epdópterus → Lepidópteros, Coleopterus → Coleópteros) e ordena pelo mais recente. */
export function mesclarPastasAgregadas(rows: PastaAgregada[]): PastaAgregada[] {
  const pastas = new Map<string, PastaAgregada>();

  for (const row of rows) {
    const tipoControle = normalizarTipoControle(row.tipoControle);
    const total = Number(row.total) || 0;
    const atual = pastas.get(tipoControle);

    if (!atual) {
      pastas.set(tipoControle, {
        tipoControle,
        total,
        latestDate: row.latestDate ?? null,
        coverChave: row.coverChave || "",
        coverUrl: row.coverUrl || "",
      });
      continue;
    }

    atual.total += total;
    if (dataMs(row.latestDate) > dataMs(atual.latestDate)) {
      atual.latestDate = row.latestDate ?? null;
      atual.coverChave = row.coverChave || "";
      atual.coverUrl = row.coverUrl || "";
    }
  }

  return [...pastas.values()].sort((a, b) => dataMs(b.latestDate) - dataMs(a.latestDate));
}
