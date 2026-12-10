export const chaveEmpresaOs = (empresa: string) => empresa.trim().toUpperCase().replace(/\s+/g, "-");

export const chaveContadorOs = (empresa: string, dataOs: string) => `${chaveEmpresaOs(empresa)}:${dataOs}`;

export const prefixoNumeroOs = (dataOs: string) => `OS-${dataOs}/`;

export const formatarNumeroOs = (dataOs: string, seq: number) =>
  `${prefixoNumeroOs(dataOs)}${String(seq || 1).padStart(3, "0")}`;

/** Sequência de um número "OS-DDMMYY/NNN" do dia informado (null quando não pertence ao dia). */
export function sequenciaNumeroOs(numeroOs: string | undefined, dataOs: string) {
  const numero = String(numeroOs || "");
  if (!numero.startsWith(prefixoNumeroOs(dataOs))) return null;
  const seq = Number(numero.split("/")[1]);
  return Number.isFinite(seq) ? seq : null;
}
