import type { RelatorioDoc } from "../../infra/dynamodb/tipos";
import { escaparRegex } from "../../helpers/texto";

export type FiltrosListagemRelatorio = {
  lote?: string;
  dataOs?: string;
  tiposControle?: string[];
};

function textoContem(valor: unknown, termoRegex: RegExp) {
  return termoRegex.test(String(valor || ""));
}

export function relatorioBateFiltros(relatorio: RelatorioDoc, filtros: FiltrosListagemRelatorio) {
  if (filtros.dataOs) {
    const prefix = `OS-${filtros.dataOs}/`;
    if (!String(relatorio.numeroOs || "").startsWith(prefix)) return false;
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

export function ordenarRelatorios(
  relatorios: RelatorioDoc[],
  ordenar: "criados" | "tratamento" = "tratamento",
) {
  const chave = ordenar === "criados" ? "createdAt" : "dataTratamento";
  return [...relatorios].sort((a, b) => {
    const ta = new Date(String(a[chave] || 0)).getTime();
    const tb = new Date(String(b[chave] || 0)).getTime();
    return tb - ta;
  });
}

export function agregarPastasDeRelatorios(relatorios: RelatorioDoc[]) {
  const porTipo = new Map<string, {
    tipoControle: string;
    total: number;
    latestDate: Date | string | null;
    coverChave: string;
    coverUrl: string;
  }>();

  const ordenados = ordenarRelatorios(relatorios, "tratamento");
  for (const relatorio of ordenados) {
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
