import { normalizarTipoControlePasta } from "./pastasRelatorios";

const TIMEZONE = "America/Sao_Paulo";
const CLIENTE_PADRAO = "Sem cliente";
const EMPRESA_PADRAO = "Sem empresa";

export type ItemSemanal = {
  id: string;
  numeroOs: string;
};

export type TipoSemanal = {
  tipoControle: string;
  total: number;
  lotes: string[];
  numerosOs: string[];
  produtos: string[];
  quantidades: string[];
  primeiraData: Date | string | null;
  ultimaData: Date | string | null;
  ids: string[];
  itens: ItemSemanal[];
};

export type ClienteSemanal = {
  cliente: string;
  total: number;
  tipos: TipoSemanal[];
};

export type EmpresaSemanal = {
  empresa: string;
  total: number;
  clientes: ClienteSemanal[];
};

export type SemanaRelatorios = {
  weekKey: string;
  inicio: string;
  fim: string;
  total: number;
  empresas: EmpresaSemanal[];
};

export type LinhaAgregadaSemanal = {
  weekStart: Date | string | null;
  empresa?: unknown;
  cliente?: unknown;
  tipoControle?: unknown;
  total?: number;
  lotes?: unknown[];
  numerosOs?: unknown[];
  produtos?: unknown[];
  quantidades?: unknown[];
  primeiraData?: Date | string | null;
  ultimaData?: Date | string | null;
  ids?: unknown[];
  itens?: unknown[];
};

function partesDataSp(date: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(partes.find((part) => part.type === type)?.value || 0);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** YYYY-MM-DD no fuso de São Paulo. */
export function formatarDataSp(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day } = partesDataSp(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * ISO week key (ex.: 2026-W10) a partir do início da semana (segunda) em SP.
 * Usa o calendário civil de SP para o cálculo da semana ISO.
 */
export function weekKeyFromWeekStart(weekStart: Date | string | null | undefined) {
  const inicio = formatarDataSp(weekStart);
  if (!inicio) return "sem-data";

  const [y, m, d] = inicio.split("-").map(Number);
  // Quinta da mesma semana ISO (segunda + 3 dias) define o ano ISO.
  const utcThursday = Date.UTC(y, m - 1, d + 3);
  const isoYear = new Date(utcThursday).getUTCFullYear();
  const jan4 = Date.UTC(isoYear, 0, 4);
  const jan4Day = new Date(jan4).getUTCDay() || 7;
  const week1Monday = jan4 - (jan4Day - 1) * 86400000;
  const week = Math.floor((Date.UTC(y, m - 1, d) - week1Monday) / 604800000) + 1;
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

export function fimSemanaFromInicio(weekStart: Date | string | null | undefined) {
  const inicio = formatarDataSp(weekStart);
  if (!inicio) return "";
  const [y, m, d] = inicio.split("-").map(Number);
  const fim = new Date(Date.UTC(y, m - 1, d + 6, 12, 0, 0));
  return `${fim.getUTCFullYear()}-${String(fim.getUTCMonth() + 1).padStart(2, "0")}-${String(fim.getUTCDate()).padStart(2, "0")}`;
}

function limparTextos(valores: unknown[] | undefined) {
  return [...new Set(
    (Array.isArray(valores) ? valores : [])
      .flatMap((item) => (Array.isArray(item) ? item : [item]))
      .map((item) => String(item || "").trim())
      .filter(Boolean),
  )].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function limparItens(valores: unknown[] | undefined): ItemSemanal[] {
  const seen = new Set<string>();
  const itens: ItemSemanal[] = [];
  for (const raw of Array.isArray(valores) ? valores : []) {
    const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const id = String(row.id || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    itens.push({
      id,
      numeroOs: String(row.numeroOs || "").trim(),
    });
  }
  return itens.sort((a, b) => {
    const os = (a.numeroOs || a.id).localeCompare(b.numeroOs || b.id, "pt-BR");
    return os || a.id.localeCompare(b.id);
  });
}

function rotulo(valor: unknown, padrao: string) {
  const texto = String(valor || "").trim();
  return texto || padrao;
}

function dataMs(value: Date | string | null | undefined) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Segunda-feira (início da semana) no calendário de America/Sao_Paulo. */
export function weekStartFromDate(value: Date | string | null | undefined): Date | null {
  const ymd = formatarDataSp(value);
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0);
  const day = new Date(utcNoon).getUTCDay() || 7; // Mon=1 ... Sun=7
  return new Date(utcNoon - (day - 1) * 86400000);
}

/** Agrupa relatórios em linhas compatíveis com montarSemanasRelatorios (sem Mongo). */
export function agregarRelatoriosSemanais(
  relatorios: Array<{
    id: string;
    empresa?: string;
    cliente?: string;
    tipoControle?: string;
    lotes?: string[];
    numeroOs?: string;
    produto?: string;
    quantidade?: string;
    dataTratamento?: Date | string | null;
  }>,
): LinhaAgregadaSemanal[] {
  type Acc = {
    weekStart: Date | null;
    empresa: string;
    cliente: string;
    tipoControle: string;
    total: number;
    lotes: unknown[];
    numerosOs: unknown[];
    produtos: unknown[];
    quantidades: unknown[];
    primeiraData: Date | string | null;
    ultimaData: Date | string | null;
    ids: string[];
    itens: Array<{ id: string; numeroOs: string }>;
  };

  const mapa = new Map<string, Acc>();

  for (const relatorio of relatorios) {
    const weekStart = weekStartFromDate(relatorio.dataTratamento);
    const empresa = String(relatorio.empresa || "");
    const cliente = String(relatorio.cliente || "");
    const tipoControle = String(relatorio.tipoControle || "");
    const chave = `${formatarDataSp(weekStart)}|${empresa}|${cliente}|${tipoControle}`;
    let acc = mapa.get(chave);
    if (!acc) {
      acc = {
        weekStart,
        empresa,
        cliente,
        tipoControle,
        total: 0,
        lotes: [],
        numerosOs: [],
        produtos: [],
        quantidades: [],
        primeiraData: null,
        ultimaData: null,
        ids: [],
        itens: [],
      };
      mapa.set(chave, acc);
    }
    acc.total += 1;
    acc.lotes.push(relatorio.lotes || []);
    if (relatorio.numeroOs) acc.numerosOs.push(relatorio.numeroOs);
    if (relatorio.produto) acc.produtos.push(relatorio.produto);
    if (relatorio.quantidade) acc.quantidades.push(relatorio.quantidade);
    acc.ids.push(relatorio.id);
    acc.itens.push({ id: relatorio.id, numeroOs: String(relatorio.numeroOs || "") });
    const data = relatorio.dataTratamento || null;
    if (!acc.primeiraData || dataMs(data) < dataMs(acc.primeiraData)) acc.primeiraData = data;
    if (!acc.ultimaData || dataMs(data) > dataMs(acc.ultimaData)) acc.ultimaData = data;
  }

  return [...mapa.values()]
    .sort((a, b) => {
      const byWeek = dataMs(b.weekStart) - dataMs(a.weekStart);
      if (byWeek) return byWeek;
      return a.empresa.localeCompare(b.empresa, "pt-BR")
        || a.cliente.localeCompare(b.cliente, "pt-BR")
        || a.tipoControle.localeCompare(b.tipoControle, "pt-BR");
    })
    .map((row) => ({
      weekStart: row.weekStart,
      empresa: row.empresa,
      cliente: row.cliente,
      tipoControle: row.tipoControle,
      total: row.total,
      lotes: row.lotes,
      numerosOs: row.numerosOs,
      produtos: row.produtos,
      quantidades: row.quantidades,
      primeiraData: row.primeiraData,
      ultimaData: row.ultimaData,
      ids: row.ids,
      itens: row.itens,
    }));
}

/** @deprecated Preferir agregarRelatoriosSemanais — mantido para testes legados. */
export function estagiosAgregacaoSemanal() {
  return [];
}

/** Monta a árvore Semana → Empresa → Cliente → Tipo a partir das linhas agregadas. */
export function montarSemanasRelatorios(rows: LinhaAgregadaSemanal[]): SemanaRelatorios[] {
  const semanas = new Map<string, SemanaRelatorios>();

  for (const row of rows) {
    const weekStart = row.weekStart;
    const weekKey = weekKeyFromWeekStart(weekStart);
    const inicio = formatarDataSp(weekStart) || "sem-data";
    const fim = fimSemanaFromInicio(weekStart) || inicio;
    const empresaNome = rotulo(row.empresa, EMPRESA_PADRAO);
    const clienteNome = rotulo(row.cliente, CLIENTE_PADRAO);
    const tipoControle = normalizarTipoControlePasta(row.tipoControle);
    const total = Number(row.total) || 0;
    const itens = limparItens(row.itens?.length ? row.itens : (row.ids || []).map((id) => ({ id, numeroOs: "" })));
    const tipo: TipoSemanal = {
      tipoControle,
      total,
      lotes: limparTextos(row.lotes),
      numerosOs: limparTextos(row.numerosOs),
      produtos: limparTextos(row.produtos),
      quantidades: limparTextos(row.quantidades),
      primeiraData: row.primeiraData ?? null,
      ultimaData: row.ultimaData ?? null,
      ids: itens.map((item) => item.id),
      itens,
    };

    let semana = semanas.get(weekKey);
    if (!semana) {
      semana = { weekKey, inicio, fim, total: 0, empresas: [] };
      semanas.set(weekKey, semana);
    }
    semana.total += total;

    let empresa = semana.empresas.find((item) => item.empresa === empresaNome);
    if (!empresa) {
      empresa = { empresa: empresaNome, total: 0, clientes: [] };
      semana.empresas.push(empresa);
    }
    empresa.total += total;

    let cliente = empresa.clientes.find((item) => item.cliente === clienteNome);
    if (!cliente) {
      cliente = { cliente: clienteNome, total: 0, tipos: [] };
      empresa.clientes.push(cliente);
    }
    cliente.total += total;

    const tipoExistente = cliente.tipos.find((item) => item.tipoControle === tipoControle);
    if (!tipoExistente) {
      cliente.tipos.push(tipo);
    } else {
      tipoExistente.total += tipo.total;
      tipoExistente.lotes = limparTextos([...tipoExistente.lotes, ...tipo.lotes]);
      tipoExistente.numerosOs = limparTextos([...tipoExistente.numerosOs, ...tipo.numerosOs]);
      tipoExistente.produtos = limparTextos([...tipoExistente.produtos, ...tipo.produtos]);
      tipoExistente.quantidades = limparTextos([...tipoExistente.quantidades, ...tipo.quantidades]);
      tipoExistente.itens = limparItens([...tipoExistente.itens, ...tipo.itens]);
      tipoExistente.ids = tipoExistente.itens.map((item) => item.id);
      if (dataMs(tipo.primeiraData) && (!tipoExistente.primeiraData || dataMs(tipo.primeiraData) < dataMs(tipoExistente.primeiraData))) {
        tipoExistente.primeiraData = tipo.primeiraData;
      }
      if (dataMs(tipo.ultimaData) > dataMs(tipoExistente.ultimaData)) {
        tipoExistente.ultimaData = tipo.ultimaData;
      }
    }
  }

  const lista = [...semanas.values()].sort((a, b) => b.inicio.localeCompare(a.inicio));

  for (const semana of lista) {
    semana.empresas.sort((a, b) => a.empresa.localeCompare(b.empresa, "pt-BR"));
    for (const empresa of semana.empresas) {
      empresa.clientes.sort((a, b) => a.cliente.localeCompare(b.cliente, "pt-BR"));
      for (const cliente of empresa.clientes) {
        cliente.tipos.sort((a, b) => a.tipoControle.localeCompare(b.tipoControle, "pt-BR"));
      }
    }
  }

  return lista;
}
