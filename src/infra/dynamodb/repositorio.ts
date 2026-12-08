import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { obterDocClient, obterTabelaRelatorios } from "./cliente";
import type {
  CadastroGlobalDoc,
  ClienteDoc,
  EmpresaDoc,
  EntityTipo,
  FuncionarioDoc,
  OsCounterDoc,
  PacoteCompartilhamentoDoc,
  RelatorioDoc,
  UsuarioDoc,
} from "./tipos";

const table = () => obterTabelaRelatorios();
const db = () => obterDocClient();
const nowIso = () => new Date().toISOString();

type DynItem = Record<string, unknown>;

function entityKey(tipo: EntityTipo, id: string) {
  return { pk: `ENTITY#${tipo}`, sk: `ID#${id}` };
}

function asIso(value: unknown, fallback = nowIso()) {
  if (!value) return fallback;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

function fromItem<T>(item: DynItem | undefined | null): T | null {
  if (!item?.payload || typeof item.payload !== "object") return null;
  return item.payload as T;
}

function buildIndexes(tipo: EntityTipo, doc: Record<string, unknown>, id: string) {
  const ts = asIso(doc.updatedAt || doc.createdAt || doc.dataTratamento);
  const collections: Record<EntityTipo, string> = {
    usuario: "fumigacao_usuarios",
    empresa: "fumigacao_empresas",
    cliente: "fumigacao_clientes",
    funcionario: "fumigacao_funcionarios",
    cadastro_global: "fumigacao_cadastros_globais",
    os_counter: "fumigacao_os_counters",
    relatorio: "fumigacao_relatorios",
    pacote_compartilhamento: "fumigacao_pacotes_compartilhamento",
  };

  const base: DynItem = {
    ...entityKey(tipo, id),
    entityType: tipo,
    collection: collections[tipo],
    id,
    gsi1pk: `TYPE#${tipo}`,
    gsi1sk: `TS#${ts}#ID#${id}`,
    source: "api",
  };

  if (tipo === "relatorio") {
    const empresa = String(doc.empresa || "sem-empresa");
    const dataTratamento = asIso(doc.dataTratamento, ts);
    base.gsi2pk = `EMPRESA#${empresa}`;
    base.gsi2sk = `TS#${dataTratamento}#ID#${id}`;
    base.empresa = empresa;
    base.tipoControle = String(doc.tipoControle || "");
    base.usuarioId = String(doc.usuarioId || "");
  }

  if (tipo === "usuario") {
    base.gsi2pk = `EMAIL#${String(doc.email || "").toLowerCase()}`;
    base.gsi2sk = `USER#${id}`;
  }

  return base;
}

async function queryAll(params: {
  IndexName?: string;
  KeyConditionExpression: string;
  ExpressionAttributeValues: Record<string, unknown>;
  ExpressionAttributeNames?: Record<string, string>;
  FilterExpression?: string;
}): Promise<DynItem[]> {
  const itens: DynItem[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const result = await db().send(new QueryCommand({
      TableName: table(),
      ...params,
      ExclusiveStartKey,
    }));
    itens.push(...((result.Items || []) as DynItem[]));
    ExclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (ExclusiveStartKey);
  return itens;
}

export async function getById<T>(tipo: EntityTipo, id: string): Promise<T | null> {
  const result = await db().send(new GetCommand({
    TableName: table(),
    Key: entityKey(tipo, id),
  }));
  return fromItem<T>(result.Item as DynItem | undefined);
}

export async function putDoc<T extends Record<string, unknown>>(
  tipo: EntityTipo,
  doc: T,
  id = String(doc.id || ""),
): Promise<T> {
  if (!id) throw new Error(`id obrigatório para ${tipo}`);
  const agora = nowIso();
  const payload = {
    ...doc,
    id,
    createdAt: doc.createdAt ? asIso(doc.createdAt) : agora,
    updatedAt: agora,
  } as T & { id: string; createdAt: string; updatedAt: string };

  const indexes = buildIndexes(tipo, payload, id);
  await db().send(new PutCommand({
    TableName: table(),
    Item: {
      ...indexes,
      mongoId: String((doc as { mongoId?: string }).mongoId || id),
      payload,
      backedUpAt: agora,
      ...(tipo === "os_counter" ? { seq: Number((doc as { seq?: number }).seq) || 0 } : {}),
    },
  }));
  return payload;
}

export async function deleteById(tipo: EntityTipo, id: string): Promise<boolean> {
  await db().send(new DeleteCommand({
    TableName: table(),
    Key: entityKey(tipo, id),
  }));
  return true;
}

export async function listByTipo<T>(tipo: EntityTipo): Promise<T[]> {
  const items = await queryAll({
    IndexName: "GSI1",
    KeyConditionExpression: "gsi1pk = :pk",
    ExpressionAttributeValues: { ":pk": `TYPE#${tipo}` },
  });
  return items.map((item) => fromItem<T>(item)).filter(Boolean) as T[];
}

export async function contarPorTipo(tipo: EntityTipo): Promise<number> {
  const items = await listByTipo(tipo);
  return items.length;
}

export async function getUsuarioByEmail(email: string): Promise<UsuarioDoc | null> {
  const items = await queryAll({
    IndexName: "GSI2",
    KeyConditionExpression: "gsi2pk = :pk",
    ExpressionAttributeValues: { ":pk": `EMAIL#${email.toLowerCase()}` },
  });
  return fromItem<UsuarioDoc>(items[0]);
}

export async function getUsuarioByRefreshHash(hash: string): Promise<UsuarioDoc | null> {
  const usuarios = await listByTipo<UsuarioDoc>("usuario");
  const agora = Date.now();
  return usuarios.find((usuario) => {
    if (usuario.refreshTokenHash !== hash) return false;
    if (!usuario.refreshTokenExpiraEm) return false;
    return new Date(usuario.refreshTokenExpiraEm).getTime() > agora;
  }) || null;
}

export async function clearRefreshByHash(hash: string): Promise<void> {
  const usuarios = await listByTipo<UsuarioDoc>("usuario");
  const alvo = usuarios.find((usuario) => usuario.refreshTokenHash === hash);
  if (!alvo) return;
  await putDoc("usuario", {
    ...alvo,
    refreshTokenHash: "",
    refreshTokenExpiraEm: null,
  });
}

export async function getUsuarioByResetHash(hash: string): Promise<UsuarioDoc | null> {
  const usuarios = await listByTipo<UsuarioDoc>("usuario");
  const agora = Date.now();
  return usuarios.find((usuario) => {
    if (usuario.resetSenhaHash !== hash) return false;
    if (!usuario.resetSenhaExpiraEm) return false;
    return new Date(usuario.resetSenhaExpiraEm).getTime() > agora;
  }) || null;
}

export async function listRelatorios(): Promise<RelatorioDoc[]> {
  return listByTipo<RelatorioDoc>("relatorio");
}

export async function getRelatorioByShareToken(hash: string): Promise<RelatorioDoc | null> {
  const relatorios = await listRelatorios();
  return relatorios.find((item) =>
    !item.excluidoEm
    && item.compartilhamento?.ativo
    && item.compartilhamento?.tokenHash === hash,
  ) || null;
}

export async function getPacoteByShareToken(hash: string): Promise<PacoteCompartilhamentoDoc | null> {
  const pacotes = await listByTipo<PacoteCompartilhamentoDoc>("pacote_compartilhamento");
  return pacotes.find((item) => item.ativo && item.tokenHash === hash) || null;
}

export async function putPacoteCompartilhamento(doc: PacoteCompartilhamentoDoc) {
  return putDoc("pacote_compartilhamento", doc);
}

export async function putUsuario(doc: UsuarioDoc) {
  return putDoc("usuario", doc);
}

export async function putEmpresa(doc: EmpresaDoc) {
  return putDoc("empresa", doc);
}

export async function putCliente(doc: ClienteDoc) {
  return putDoc("cliente", doc);
}

export async function putFuncionario(doc: FuncionarioDoc) {
  return putDoc("funcionario", doc);
}

export async function putCadastroGlobal(doc: CadastroGlobalDoc) {
  return putDoc("cadastro_global", doc);
}

export async function putRelatorio(doc: RelatorioDoc) {
  return putDoc("relatorio", doc);
}

export async function empresaExistePorNome(nome: string): Promise<boolean> {
  const empresas = await listByTipo<EmpresaDoc>("empresa");
  return empresas.some((empresa) => empresa.nome === nome);
}

export async function sincronizarListaPorNome(
  tipo: "cliente" | "funcionario",
  nomes: string[],
): Promise<Array<ClienteDoc | FuncionarioDoc>> {
  const atuais = await listByTipo<ClienteDoc | FuncionarioDoc>(tipo);
  const porNome = new Map(atuais.map((item) => [item.nome, item]));
  const agora = nowIso();
  const ativos: Array<ClienteDoc | FuncionarioDoc> = [];

  for (const item of atuais) {
    if (!nomes.includes(item.nome) && item.ativo !== false) {
      await putDoc(tipo, { ...item, ativo: false, updatedAt: agora });
    }
  }

  for (const nome of nomes) {
    const existente = porNome.get(nome);
    const salvo = await putDoc(tipo, {
      id: existente?.id || cryptoRandomId(),
      nome,
      ativo: true,
      createdAt: existente?.createdAt || agora,
    });
    ativos.push(salvo);
  }

  return ativos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function cryptoRandomId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function incrementarOsCounter(input: {
  dataKey: string;
  dataOs: string;
  empresa: string;
  relatorioId: string;
  seqInicial?: number;
}): Promise<OsCounterDoc> {
  const id = input.dataKey;
  const agora = nowIso();
  const key = entityKey("os_counter", id);
  const zero = input.seqInicial && input.seqInicial > 0 ? input.seqInicial : 0;

  // Só atributos top-level no incremento atômico: paths aninhados em `payload.*`
  // quebram quando o item ainda não existe (payload não é um Map).
  const result = await db().send(new UpdateCommand({
    TableName: table(),
    Key: key,
    UpdateExpression: `
      SET #seq = if_not_exists(#seq, :zero) + :one,
          dataKey = if_not_exists(dataKey, :dk),
          dataOs = :dos,
          empresa = :emp,
          ultimoRelatorioId = :rid,
          updatedAt = :now,
          createdAt = if_not_exists(createdAt, :now),
          entityType = :et,
          #collection = :col,
          id = :id,
          gsi1pk = :g1pk,
          gsi1sk = :g1sk,
          #source = :src,
          mongoId = if_not_exists(mongoId, :id)
    `.replace(/\s+/g, " ").trim(),
    ExpressionAttributeNames: {
      "#seq": "seq",
      "#collection": "collection",
      "#source": "source",
    },
    ExpressionAttributeValues: {
      ":zero": zero,
      ":one": 1,
      ":dk": id,
      ":dos": input.dataOs,
      ":emp": input.empresa,
      ":rid": input.relatorioId,
      ":now": agora,
      ":et": "os_counter",
      ":col": "fumigacao_os_counters",
      ":id": id,
      ":g1pk": "TYPE#os_counter",
      ":g1sk": `TS#${agora}#ID#${id}`,
      ":src": "api",
    },
    ReturnValues: "ALL_NEW",
  }));

  const seq = Number(result.Attributes?.seq) || zero + 1;
  const createdAt = String(result.Attributes?.createdAt || agora);
  const doc: OsCounterDoc = {
    id,
    dataKey: id,
    dataOs: input.dataOs,
    empresa: input.empresa,
    seq,
    ultimoRelatorioId: input.relatorioId,
    createdAt,
    updatedAt: agora,
  };

  await db().send(new UpdateCommand({
    TableName: table(),
    Key: key,
    UpdateExpression: "SET payload = :payload",
    ExpressionAttributeValues: {
      ":payload": doc,
    },
  }));

  return doc;
}

export async function maiorSequenciaOs(empresa: string, dataOs: string): Promise<number> {
  const relatorios = await listRelatorios();
  const prefix = `OS-${dataOs}/`;
  return relatorios.reduce((maior, item) => {
    if (item.empresa !== empresa) return maior;
    const numeroOs = String(item.numeroOs || "");
    if (!numeroOs.startsWith(prefix)) return maior;
    const seq = Number(numeroOs.split("/")[1]);
    return Number.isFinite(seq) ? Math.max(maior, seq) : maior;
  }, 0);
}
