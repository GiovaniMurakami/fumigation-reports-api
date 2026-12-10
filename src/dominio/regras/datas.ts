export const TIMEZONE = "America/Sao_Paulo";

type ValorData = Date | string | null | undefined;

export function paraData(valor: unknown): Date | null {
  if (!valor) return null;
  const data = valor instanceof Date ? valor : new Date(String(valor));
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Epoch em ms; 0 para ausente/inválido (útil em ordenações). */
export function dataMs(valor: ValorData) {
  return paraData(valor)?.getTime() ?? 0;
}

function partesDataSp(data: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(data);
  const get = (type: string) => Number(partes.find((parte) => parte.type === type)?.value || 0);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** YYYY-MM-DD no fuso de São Paulo ("" quando inválida). */
export function formatarDataSp(valor: ValorData) {
  const data = paraData(valor);
  if (!data) return "";
  const { year, month, day } = partesDataSp(data);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** dd/mm/aaaa no fuso de São Paulo ("Sem data" quando inválida). */
export function rotuloDataSp(valor: ValorData) {
  const data = paraData(valor);
  if (!data) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TIMEZONE, dateStyle: "short" }).format(data);
}

/** DDMMYY no fuso de São Paulo, usado nos números de OS. */
export function chaveDataOs(data: Date) {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).formatToParts(data);
  const get = (type: string) => partes.find((parte) => parte.type === type)?.value || "";
  return `${get("day")}${get("month")}${get("year")}`;
}

/** Converte YYYY-MM-DD (query) para DDMMYY; "" quando o formato é inválido. */
export function chaveDataOsDeIso(valor: string) {
  const match = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const [, ano, mes, dia] = match;
  return `${dia}${mes}${ano.slice(-2)}`;
}
