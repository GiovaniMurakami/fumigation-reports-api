import type { Relatorio } from "../entidade/relatorio";
import { escaparRegex } from "../../helpers/texto";
import { formatarDataSp } from "./datas";

export type FiltrosListagemRelatorio = {
  lote?: string;
  dataOs?: string;
  /** YYYY-MM-DD inclusive, by dataTratamento (SP calendar day). */
  dataInicio?: string;
  /** YYYY-MM-DD inclusive, by dataTratamento (SP calendar day). */
  dataFim?: string;
  tiposControle?: string[];
};

export type OrdenacaoRelatorios = "criados" | "tratamento";

function textoContem(valor: unknown, termoRegex: RegExp) {
  return termoRegex.test(String(valor || ""));
}

export function relatorioBateFiltros(relatorio: Relatorio, filtros: FiltrosListagemRelatorio) {
  if (filtros.dataOs) {
    const prefix = `OS-${filtros.dataOs}/`;
    if (!String(relatorio.numeroOs || "").startsWith(prefix)) return false;
  }

  if (filtros.dataInicio || filtros.dataFim) {
    const dia = formatarDataSp(relatorio.dataTratamento);
    if (!dia) return false;
    if (filtros.dataInicio && dia < filtros.dataInicio) return false;
    if (filtros.dataFim && dia > filtros.dataFim) return false;
  }

  if (filtros.tiposControle?.length) {
    if (!filtros.tiposControle.includes(String(relatorio.tipoControle || ""))) return false;
  }

  if (filtros.lote) {
    const termo = new RegExp(escaparRegex(filtros.lote), "i");
    const campos = [
      ...(relatorio.lotes || []),
      relatorio.numeroOs,
      relatorio.tipoControle,
      relatorio.unidadeCliente,
      relatorio.cliente,
      relatorio.produto,
      relatorio.quantidade,
      relatorio.placaVeiculo,
      ...(relatorio.lotesQuantidades || []).flatMap((item) => [item.lote, item.quantidade]),
    ];
    if (!campos.some((campo) => textoContem(campo, termo))) return false;
  }

  return true;
}

export function ordenarRelatorios(relatorios: Relatorio[], ordenar: OrdenacaoRelatorios = "tratamento") {
  const chave = ordenar === "criados" ? "createdAt" : "dataTratamento";
  return [...relatorios].sort((a, b) => {
    const ta = new Date(String(a[chave] || 0)).getTime();
    const tb = new Date(String(b[chave] || 0)).getTime();
    return tb - ta;
  });
}
