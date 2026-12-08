import type { RelatorioDoc } from "../../infra/dynamodb/tipos";

export const DIAS_STANDBY_EXCLUSAO = 7;

export function relatorioExcluido(relatorio: RelatorioDoc | null | undefined) {
  return Boolean(relatorio?.excluidoEm);
}

export function marcarExclusaoStandby(relatorio: RelatorioDoc, agora = new Date()): RelatorioDoc {
  const excluirApos = new Date(agora.getTime() + DIAS_STANDBY_EXCLUSAO * 24 * 60 * 60 * 1000);
  const compartilhamento = relatorio.compartilhamento
    ? { ...relatorio.compartilhamento, ativo: false }
    : relatorio.compartilhamento;

  return {
    ...relatorio,
    compartilhamento,
    excluidoEm: agora.toISOString(),
    excluirApos: excluirApos.toISOString(),
  };
}

export function devePurgarRelatorio(relatorio: RelatorioDoc, agora = new Date()) {
  if (!relatorio.excluidoEm || !relatorio.excluirApos) return false;
  const limite = new Date(String(relatorio.excluirApos));
  if (Number.isNaN(limite.getTime())) return false;
  return limite.getTime() <= agora.getTime();
}

export function filtrarRelatoriosAtivos(relatorios: RelatorioDoc[]) {
  return relatorios.filter((item) => !relatorioExcluido(item));
}
