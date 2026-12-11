import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { obterDocClient, obterTabelaRelatorios } from "../cliente";

export type EntityTipo =
  | "usuario"
  | "empresa"
  | "cliente"
  | "funcionario"
  | "cadastro_global"
  | "os_counter"
  | "relatorio"
  | "pacote_compartilhamento";

export type DynamoItem = Record<string, unknown>;

/** Nome da coleção Mongo de origem, mantido em cada item para rastreabilidade. */
const COLECOES: Record<EntityTipo, string> = {
  usuario: "fumigacao_usuarios",
  empresa: "fumigacao_empresas",
  cliente: "fumigacao_clientes",
  funcionario: "fumigacao_funcionarios",
  cadastro_global: "fumigacao_cadastros_globais",
  os_counter: "fumigacao_os_counters",
  relatorio: "fumigacao_relatorios",
  pacote_compartilhamento: "fumigacao_pacotes_compartilhamento",
};

type ParametrosConsulta = {
  IndexName?: string;
  KeyConditionExpression: string;
  ExpressionAttributeValues: Record<string, unknown>;
  ExpressionAttributeNames?: Record<string, string>;
  FilterExpression?: string;
};

export const agoraIso = () => new Date().toISOString();

export function paraIso(valor: unknown, fallback = agoraIso()) {
  if (!valor) return fallback;
  if (valor instanceof Date) return valor.toISOString();
  const data = new Date(String(valor));
  return Number.isNaN(data.getTime()) ? fallback : data.toISOString();
}

type DocToken = {
  ativo?: boolean;
  tokenHash?: string | null;
  tokenHashLegado?: string | null;
  compartilhamento?: DocToken;
  refreshTokenHash?: string;
  resetSenhaHash?: string;
};

/**
 * Chaves dos índices de token (GSI3 = hash principal, GSI4 = hash secundário). Só existem enquanto
 * o token está ativo: como o Put substitui o item, limpar o hash remove a entrada do índice.
 */
export function indicesToken(tipo: EntityTipo, doc: Record<string, unknown>): DynamoItem {
  const dados = doc as DocToken;
  const indices: DynamoItem = {};
  const compartilhamento = tipo === "relatorio" ? dados.compartilhamento : tipo === "pacote_compartilhamento" ? dados : null;
  const prefixo = tipo === "relatorio" ? "SHARE" : "PACOTE";
  if (compartilhamento?.ativo) {
    if (compartilhamento.tokenHash) indices.gsi3pk = `${prefixo}#${compartilhamento.tokenHash}`;
    if (compartilhamento.tokenHashLegado) indices.gsi4pk = `${prefixo}#${compartilhamento.tokenHashLegado}`;
  }
  if (tipo === "usuario") {
    if (dados.refreshTokenHash) indices.gsi3pk = `REFRESH#${dados.refreshTokenHash}`;
    if (dados.resetSenhaHash) indices.gsi4pk = `RESET#${dados.resetSenhaHash}`;
  }
  return indices;
}

/**
 * Tabela única (pk/sk) com GSI1 por tipo, GSI2 por e-mail (usuário) ou empresa (relatório)
 * e GSI3/GSI4 por hash de token (KEYS_ONLY). O documento de negócio fica inteiro em `payload`.
 */
export abstract class BaseDynamoRepositorio {
  protected get db() {
    return obterDocClient();
  }

  protected get tabela() {
    return obterTabelaRelatorios();
  }

  protected chave(tipo: EntityTipo, id: string) {
    return { pk: `ENTITY#${tipo}`, sk: `ID#${id}` };
  }

  protected doItem<T>(item: DynamoItem | undefined | null): T | null {
    if (!item?.payload || typeof item.payload !== "object") return null;
    return item.payload as T;
  }

  protected indices(tipo: EntityTipo, doc: Record<string, unknown>, id: string) {
    const ts = paraIso(doc.updatedAt || doc.createdAt || doc.dataTratamento);
    const base: DynamoItem = {
      ...this.chave(tipo, id),
      entityType: tipo,
      collection: COLECOES[tipo],
      id,
      gsi1pk: `TYPE#${tipo}`,
      gsi1sk: `TS#${ts}#ID#${id}`,
      source: "api",
    };

    if (tipo === "relatorio") {
      const empresa = String(doc.empresa || "sem-empresa");
      const dataTratamento = paraIso(doc.dataTratamento, ts);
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

    return { ...base, ...indicesToken(tipo, doc) };
  }

  protected async consultarTodos(params: ParametrosConsulta): Promise<DynamoItem[]> {
    const itens: DynamoItem[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const resultado = await this.db.send(new QueryCommand({
        TableName: this.tabela,
        ...params,
        ExclusiveStartKey,
      }));
      itens.push(...((resultado.Items || []) as DynamoItem[]));
      ExclusiveStartKey = resultado.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (ExclusiveStartKey);
    return itens;
  }

  protected async buscarDoc<T>(tipo: EntityTipo, id: string): Promise<T | null> {
    const resultado = await this.db.send(new GetCommand({
      TableName: this.tabela,
      Key: this.chave(tipo, id),
    }));
    return this.doItem<T>(resultado.Item as DynamoItem | undefined);
  }

  /** Grava o documento com createdAt preservado e updatedAt renovado; devolve o payload salvo. */
  protected async salvarDoc<T extends object>(tipo: EntityTipo, doc: T, idInformado?: string): Promise<T> {
    const dados = doc as Record<string, unknown>;
    const id = idInformado ?? String(dados.id || "");
    if (!id) throw new Error(`id obrigatório para ${tipo}`);
    const agora = agoraIso();
    const payload = {
      ...doc,
      id,
      createdAt: dados.createdAt ? paraIso(dados.createdAt) : agora,
      updatedAt: agora,
    } as T & { id: string; createdAt: string; updatedAt: string };

    await this.db.send(new PutCommand({
      TableName: this.tabela,
      Item: {
        ...this.indices(tipo, payload, id),
        mongoId: String(dados.mongoId || id),
        payload,
        backedUpAt: agora,
        ...(tipo === "os_counter" ? { seq: Number(dados.seq) || 0 } : {}),
      },
    }));
    return payload;
  }

  protected async excluirDoc(tipo: EntityTipo, id: string): Promise<void> {
    await this.db.send(new DeleteCommand({
      TableName: this.tabela,
      Key: this.chave(tipo, id),
    }));
  }

  /** Documentos cujo hash de token está em GSI3 ou GSI4 (o payload vem de leitura consistente na tabela). */
  protected async buscarDocsPorToken<T>(tipo: EntityTipo, chaveIndice: string): Promise<T[]> {
    const docs: T[] = [];
    const vistos = new Set<string>();
    for (const [IndexName, atributo] of [["GSI3", "gsi3pk"], ["GSI4", "gsi4pk"]]) {
      const chaves = await this.consultarTodos({
        IndexName,
        KeyConditionExpression: `${atributo} = :pk`,
        ExpressionAttributeValues: { ":pk": chaveIndice },
      });
      for (const chave of chaves) {
        const sk = String(chave.sk || "");
        if (chave.pk !== `ENTITY#${tipo}` || vistos.has(sk)) continue;
        vistos.add(sk);
        const doc = await this.buscarDoc<T>(tipo, sk.replace(/^ID#/, ""));
        if (doc) docs.push(doc);
      }
    }
    return docs;
  }

  protected async listarDocs<T>(tipo: EntityTipo): Promise<T[]> {
    const itens = await this.consultarTodos({
      IndexName: "GSI1",
      KeyConditionExpression: "gsi1pk = :pk",
      ExpressionAttributeValues: { ":pk": `TYPE#${tipo}` },
    });
    return itens.map((item) => this.doItem<T>(item)).filter(Boolean) as T[];
  }
}
