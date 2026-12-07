import { incrementarOsCounter, maiorSequenciaOs } from "../../infra/dynamodb/repositorio";

const chaveDataOs = (date: Date) => {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => partes.find(part => part.type === type)?.value || "";
  return `${get("day")}${get("month")}${get("year")}`;
};

const chaveEmpresa = (empresa: string) => empresa.trim().toUpperCase().replace(/\s+/g, "-");

const chaveContador = (empresa: string, dataKey: string) => `${chaveEmpresa(empresa)}:${dataKey}`;

export async function gerarNumeroOs(dataTratamento: Date, empresa: string, relatorioId: string) {
  const dataKey = chaveDataOs(dataTratamento);
  const counterKey = chaveContador(empresa, dataKey);
  const seqInicial = await maiorSequenciaOs(empresa, dataKey);

  const contador = await incrementarOsCounter({
    dataKey: counterKey,
    dataOs: dataKey,
    empresa,
    relatorioId,
    seqInicial,
  });

  return `OS-${dataKey}/${String(contador.seq || 1).padStart(3, "0")}`;
}
