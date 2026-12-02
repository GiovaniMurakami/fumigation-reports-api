export const CHAVE_AERACAO = "Aeração";
export const CHAVE_DATA_AERACAO = "Data da aeração";

export function relatorioEstaAerado(dados: Record<string, unknown> | null | undefined) {
  const valor = dados?.[CHAVE_AERACAO];
  if (valor == null) return false;
  const texto = String(valor).trim().toLocaleLowerCase("pt-BR");
  return texto === "sim" || texto === "aerado" || texto === "true";
}

export function resolverDataAeracao(data?: Date | string | null) {
  if (data instanceof Date) {
    return Number.isNaN(data.getTime()) ? null : data;
  }
  if (typeof data === "string" && data.trim()) {
    const parsed = new Date(data);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return new Date();
}

export function montarDadosAeracao(
  dadosAtuais: Record<string, unknown> | null | undefined,
  data?: Date | string | null,
) {
  const resolvida = resolverDataAeracao(data);
  if (!resolvida) {
    throw new Error("Informe uma data válida para a aeração.");
  }
  return {
    ...(dadosAtuais || {}),
    [CHAVE_AERACAO]: "Sim",
    [CHAVE_DATA_AERACAO]: resolvida.toISOString(),
  } as Record<string, unknown>;
}
