export const TIPO_FEROMONIO_LEPIDOPTEROS = "Arm. Feromônio - Lepidópteros";
export const TIPO_FEROMONIO_EPDOPTERUS = "Arm. Feromônio - Epdópterus";
export const TIPO_FEROMONIO_COLEOPTEROS = "Arm. Feromônio - Coleópteros";
export const TIPO_FEROMONIO_COLEOPTERUS = "Arm. Feromônio - Coleopterus";
export const TIPO_CONTROLE_PADRAO = "Relatório de controle";
export const TIPO_CARREGAMENTO = "Carregamento";

/** Grafias legadas → nome canônico do tipo de controle. */
const ALIASES_TIPO_CONTROLE: Record<string, string> = {
  [TIPO_FEROMONIO_EPDOPTERUS]: TIPO_FEROMONIO_LEPIDOPTEROS,
  [TIPO_FEROMONIO_COLEOPTERUS]: TIPO_FEROMONIO_COLEOPTEROS,
};

/** Nome canônico (aliases mesclados); vazio vira o rótulo padrão. */
export function normalizarTipoControle(tipo: unknown) {
  const valor = String(tipo || "").trim();
  if (!valor) return TIPO_CONTROLE_PADRAO;
  return ALIASES_TIPO_CONTROLE[valor] ?? valor;
}

/** O tipo informado mais as grafias legadas que apontam para ele. */
export function variantesTipoControle(tipo: string) {
  const aliases = Object.keys(ALIASES_TIPO_CONTROLE).filter((alias) => ALIASES_TIPO_CONTROLE[alias] === tipo);
  return [tipo, ...aliases];
}

export function ehCarregamento(tipoControle?: string | null) {
  return String(tipoControle || "").trim() === TIPO_CARREGAMENTO;
}
