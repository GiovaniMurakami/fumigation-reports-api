import { z } from "zod";
import { TIPO_CARREGAMENTO, normalizarTipoControle } from "../../dominio/regras/tiposControle";

// ---------- Auth ----------

export const cadastroSchema = z.object({
  nome: z.string().trim().min(2).max(100),
  email: z.email(),
  senha: z.string().min(8).max(72),
});

export const loginSchema = z.object({
  email: z.email(),
  senha: z.string().min(1),
});

export const esqueciSenhaSchema = z.object({
  email: z.email(),
});

export const redefinirSenhaSchema = z.object({
  token: z.string().min(20).max(500),
  senha: z.string().min(8).max(72),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(32).max(500),
});

// ---------- Upload / relatório ----------

export const uploadFotoSchema = z.object({
  nome: z.string().min(1).max(200),
  contentType: z.string().regex(/^image\/(jpeg|png|webp)$/),
  tamanho: z.number().int().positive().max(10 * 1024 * 1024),
});

export const DADOS_RELATORIO_MAX_BYTES = 100 * 1024;
export const DADOS_RELATORIO_MAX_PROFUNDIDADE = 8;

function profundidade(valor: unknown, limite: number, nivel = 0): number {
  if (nivel > limite || !valor || typeof valor !== "object") return nivel;
  let maior = nivel + 1;
  for (const item of Object.values(valor as Record<string, unknown>)) {
    maior = Math.max(maior, profundidade(item, limite, nivel + 1));
    if (maior > limite) break;
  }
  return maior;
}

/** `dados` é JSON livre do formulário: limita aninhamento (antes de serializar) e tamanho. */
const dadosRelatorioSchema = z.record(z.string(), z.unknown()).superRefine((dados, ctx) => {
  if (profundidade(dados, DADOS_RELATORIO_MAX_PROFUNDIDADE) > DADOS_RELATORIO_MAX_PROFUNDIDADE) {
    ctx.addIssue({ code: "custom", message: `Dados do formulário com mais de ${DADOS_RELATORIO_MAX_PROFUNDIDADE} níveis.` });
    return;
  }
  if (Buffer.byteLength(JSON.stringify(dados), "utf8") > DADOS_RELATORIO_MAX_BYTES) {
    ctx.addIssue({ code: "custom", message: "Dados do formulário excedem 100 KB." });
  }
});

const fotoSchema = z.object({
  url: z.url({ protocol: /^https$/ }),
  chave: z.string().min(1),
  nome: z.string().min(1).max(200),
  contentType: z.string().regex(/^image\/(jpeg|png|webp)$/),
});

const loteQuantidadeSchema = z.object({
  lote: z.string().trim().min(1).max(80),
  quantidade: z.string().trim().min(1).max(80),
});

const assinaturaSchema = fotoSchema.extend({
  id: z.string().min(1).optional(),
  cargo: z.string().trim().max(120).optional(),
});

export const relatorioSchema = z.object({
  empresa: z.string().trim().max(120).optional(),
  assinaturaIds: z.array(z.string().trim().min(1)).max(10).optional(),
  lotes: z.array(z.string().trim().min(1).max(80)).optional(),
  lotesQuantidades: z.array(loteQuantidadeSchema).max(200).optional(),
  cliente: z.string().trim().max(160).optional(),
  produto: z.string().trim().max(120).optional(),
  quantidade: z.string().trim().max(80).optional(),
  placaVeiculo: z.string().trim().max(20).optional(),
  dataTratamento: z.iso.datetime().optional(),
  dataInicio: z.iso.datetime().optional(),
  dataFim: z.iso.datetime().optional(),
  formularioTitulo: z.string().trim().max(120).optional(),
  unidadeCliente: z.string().trim().max(120).optional(),
  areaSetor: z.string().trim().max(180).optional(),
  tipoControle: z.string().trim().min(1).max(120),
  numeroOs: z.string().trim().max(80).optional(),
  realizadoPor: z.string().trim().max(120).optional(),
  dados: dadosRelatorioSchema.optional(),
  fotos: z.array(fotoSchema).default([]),
});

export type DadosRelatorio = z.infer<typeof relatorioSchema>;

export const atualizarRelatorioSchema = relatorioSchema
  .partial()
  .extend({
    dataInicio: z.iso.datetime().nullable().optional(),
    dataFim: z.iso.datetime().nullable().optional(),
    dados: dadosRelatorioSchema.optional(),
  });

export type DadosAtualizacaoRelatorio = z.infer<typeof atualizarRelatorioSchema>;

// ---------- Usuários / empresas / cadastros ----------

export const validarUsuarioSchema = z.object({
  empresa: z.string().trim().max(120).optional(),
  empresas: z.array(z.string().trim().min(2).max(120)).max(50).optional(),
  tiposControle: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  role: z.enum(["admin", "funcionario", "leitor"]).default("leitor"),
});

export type DadosValidacaoUsuario = z.infer<typeof validarUsuarioSchema>;

const listaTextoSchema = z.array(z.string().trim().min(1).max(160)).max(200).default([]);

const emailListaSchema = z.array(z.string().trim().email().max(160)).max(20).default([]);

export const empresaSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  unidades: listaTextoSchema,
  areasSetores: listaTextoSchema,
  notificacoesEmail: z.record(z.string().trim().min(1).max(120), emailListaSchema).default({}),
});

export const cadastroGlobalSchema = z.object({
  assinaturas: z.array(assinaturaSchema.extend({
    nome: z.string().trim().min(2).max(120),
  })).max(20).default([]),
});

export type DadosCadastroGlobal = z.infer<typeof cadastroGlobalSchema>;

export const funcionariosSchema = z.object({
  funcionarios: listaTextoSchema,
});

export const clientesSchema = z.object({
  clientes: listaTextoSchema,
});

// ---------- Params ----------

export const idParamsSchema = z.object({ id: z.string() });

export const tokenParamsSchema = z.object({ token: z.string() });

// ---------- Query strings (lenientes: valores inválidos são ignorados) ----------

const valorQuery = z.unknown().optional();

const textoQuery = (valor: unknown) => (typeof valor === "string" ? valor : undefined);

/** Inteiro >= minimo (limitado a maximo); qualquer outro valor vira o padrão. Arrays usam o 1º item. */
function inteiroQuery(valor: unknown, padrao: number, minimo: number, maximo?: number) {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const numero = typeof bruto === "string" ? Number(bruto) : Number.NaN;
  if (!Number.isInteger(numero) || numero < minimo) return padrao;
  return typeof maximo === "number" ? Math.min(numero, maximo) : numero;
}

/** Aceita só YYYY-MM-DD; qualquer outro valor vira string vazia. */
function dataIsoQuery(valor: unknown) {
  const texto = textoQuery(valor) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto : "";
}

const filtrosQueryShape = {
  lote: valorQuery,
  dataOs: valorQuery,
  dataInicio: valorQuery,
  dataFim: valorQuery,
  tipoControle: valorQuery,
};

export type FiltrosRelatoriosQuery = {
  lote?: string;
  dataOs?: string;
  dataInicio?: string;
  dataFim?: string;
  tipoControle?: string;
};

function filtrosDeQuery(query: Record<string, unknown>): FiltrosRelatoriosQuery {
  return {
    lote: textoQuery(query.lote),
    dataOs: textoQuery(query.dataOs),
    dataInicio: dataIsoQuery(query.dataInicio),
    dataFim: dataIsoQuery(query.dataFim),
    tipoControle: textoQuery(query.tipoControle),
  };
}

export const filtrosRelatoriosQuerySchema = z.object(filtrosQueryShape).transform((query): FiltrosRelatoriosQuery => (
  filtrosDeQuery(query as Record<string, unknown>)
));

export const PAGINA_PADRAO = 1;
export const LIMITE_PADRAO_RELATORIOS = 20;
export const LIMITE_MAXIMO_RELATORIOS = 100;

/** Aceita pagina/page e limite/limit; ordenar=criados ou tratamento (padrão). */
export const listarRelatoriosQuerySchema = z.object({
  ...filtrosQueryShape,
  ordenar: valorQuery,
  pagina: valorQuery,
  page: valorQuery,
  limite: valorQuery,
  limit: valorQuery,
}).transform((query) => ({
  filtros: filtrosDeQuery(query as Record<string, unknown>),
  ordenar: query.ordenar === "criados" ? "criados" as const : "tratamento" as const,
  pagina: inteiroQuery(query.pagina ?? query.page, PAGINA_PADRAO, 1),
  limite: inteiroQuery(query.limite ?? query.limit, LIMITE_PADRAO_RELATORIOS, 1, LIMITE_MAXIMO_RELATORIOS),
}));

/** Igual aos filtros comuns, mas tipoControle vazio/ausente vira "Carregamento". */
export const diariosRelatoriosQuerySchema = z.object(filtrosQueryShape).transform((query): FiltrosRelatoriosQuery & { tipoControle: string } => {
  const filtros = filtrosDeQuery(query as Record<string, unknown>);
  return {
    ...filtros,
    tipoControle: filtros.tipoControle?.trim() || TIPO_CARREGAMENTO,
  };
});

export const estoqueDisponivelQuerySchema = z.object({ lote: valorQuery }).transform((query) => ({
  lote: textoQuery(query.lote),
}));

export const imagemProxyQuerySchema = z.object({ url: valorQuery }).transform((query) => ({
  url: textoQuery(query.url) ?? "",
}));

// ---------- Pacotes de compartilhamento ----------

const comoObjeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === "object" ? valor as Record<string, unknown> : {};

const textoLivre = (valor: unknown) => String(valor || "").trim();

const tipoControlePacote = (valor: unknown) => {
  const bruto = textoLivre(valor);
  return bruto ? normalizarTipoControle(bruto) : "";
};

/**
 * `tiposControle` (opcional) permite um pacote com vários tipos: os relatórios são filtrados pela
 * lista e `tipoControle` passa a ser só o rótulo/identificador do pacote.
 */
export const compartilharPacoteSchema = z.unknown().transform((valor) => {
  const corpo = comoObjeto(valor);
  const idsBrutos = Array.isArray(corpo.relatorioIds) ? corpo.relatorioIds as unknown[] : [];
  const tiposBrutos = Array.isArray(corpo.tiposControle) ? corpo.tiposControle as unknown[] : [];
  const tiposControle = [...new Set(tiposBrutos.map(tipoControlePacote).filter(Boolean))].slice(0, 50);
  return {
    weekKey: textoLivre(corpo.weekKey),
    inicio: textoLivre(corpo.inicio),
    fim: textoLivre(corpo.fim),
    tipoControle: tipoControlePacote(corpo.tipoControle) || tiposControle.join(" + "),
    tiposControle,
    cliente: textoLivre(corpo.cliente),
    relatorioIds: [...new Set(idsBrutos.map(textoLivre).filter((id) => id.length > 0))],
  };
}).refine(
  (dados) => Boolean(dados.weekKey && (dados.tipoControle || dados.cliente) && dados.relatorioIds.length),
  { message: "Informe a semana/dia, o tipo ou o cliente, e os relatórios do pacote." },
);

export type DadosCompartilharPacote = Omit<z.infer<typeof compartilharPacoteSchema>, "tiposControle"> & { tiposControle?: string[] };

/** Campos vêm do body e, quando ausentes/vazios, da query string. */
export const revogarPacoteSchema = z.object({ corpo: z.unknown(), query: z.unknown() }).transform(({ corpo, query }) => {
  const doCorpo = comoObjeto(corpo);
  const daQuery = comoObjeto(query);
  const campo = (nome: string) => doCorpo[nome] || daQuery[nome];
  return {
    weekKey: textoLivre(campo("weekKey")),
    tipoControle: tipoControlePacote(campo("tipoControle")),
    cliente: textoLivre(campo("cliente")),
  };
}).refine(
  (dados) => Boolean(dados.weekKey && (dados.tipoControle || dados.cliente)),
  { message: "Informe a semana/dia e o tipo ou o cliente do pacote." },
);

export type DadosRevogarPacote = z.infer<typeof revogarPacoteSchema>;
