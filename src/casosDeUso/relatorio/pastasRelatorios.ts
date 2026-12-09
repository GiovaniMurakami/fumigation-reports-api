export const TIPO_FEROMONIO_LEPIDOPTEROS = "Arm. Feromônio - Lepidópteros";
export const TIPO_FEROMONIO_EPDOPTERUS = "Arm. Feromônio - Epdópterus";
export const TIPO_FEROMONIO_COLEOPTEROS = "Arm. Feromônio - Coleópteros";
export const TIPO_FEROMONIO_COLEOPTERUS = "Arm. Feromônio - Coleopterus";
export const TIPO_CONTROLE_PADRAO = "Relatório de controle";

export type PastaAgregada = {
  tipoControle: string;
  total: number;
  latestDate: Date | string | null;
  coverChave?: string;
  coverUrl?: string;
};

export function normalizarTipoControlePasta(tipo: unknown) {
  const valor = String(tipo || "").trim();
  if (!valor) return TIPO_CONTROLE_PADRAO;
  if (valor === TIPO_FEROMONIO_EPDOPTERUS) return TIPO_FEROMONIO_LEPIDOPTEROS;
  if (valor === TIPO_FEROMONIO_COLEOPTERUS) return TIPO_FEROMONIO_COLEOPTEROS;
  return valor;
}

function dataMs(value: Date | string | null | undefined) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Une aliases (ex.: Epdópterus → Lepidópteros, Coleopterus → Coleópteros) e ordena pelo mais recente. */
export function mesclarPastasAgregadas(rows: PastaAgregada[]): PastaAgregada[] {
  const pastas = new Map<string, PastaAgregada>();

  for (const row of rows) {
    const tipoControle = normalizarTipoControlePasta(row.tipoControle);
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

  return [...pastas.values()].sort(
    (a, b) => dataMs(b.latestDate) - dataMs(a.latestDate),
  );
}
