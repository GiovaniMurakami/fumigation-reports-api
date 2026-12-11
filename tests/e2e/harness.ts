import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import jwt from "jsonwebtoken";
import request from "supertest";

type Item = Record<string, any>;

const clonar = <T>(valor: T): T => (valor === undefined ? valor : JSON.parse(JSON.stringify(valor)));
const chaveItem = (item: { pk: string; sk: string }) => `${item.pk}|${item.sk}`;

/** DynamoDB em memória com a mesma semântica usada pela API (DocumentClient). */
export class DynamoFake {
  itens = new Map<string, Item>();
  tamanhoPagina = 2;
  comandos: Array<{ nome: string; input: any }> = [];

  limpar() {
    this.itens.clear();
    this.comandos = [];
  }

  colocar(item: Item) {
    this.itens.set(chaveItem(item as { pk: string; sk: string }), clonar(item));
  }

  item(tipo: string, id: string): Item | undefined {
    return clonar(this.itens.get(`ENTITY#${tipo}|ID#${id}`));
  }

  docs(tipo: string): Item[] {
    return [...this.itens.values()]
      .filter((item) => item.pk === `ENTITY#${tipo}`)
      .map((item) => clonar(item.payload));
  }

  async send(command: { constructor: { name: string }; input: any }) {
    const nome = command.constructor.name;
    const input = command.input;
    this.comandos.push({ nome, input: clonar(input) });
    switch (nome) {
      case "GetCommand":
        return { Item: clonar(this.itens.get(chaveItem(input.Key))) };
      case "PutCommand":
        this.colocar(input.Item);
        return {};
      case "DeleteCommand":
        this.itens.delete(chaveItem(input.Key));
        return {};
      case "QueryCommand":
        return this.query(input);
      case "UpdateCommand":
        return this.update(input);
      default:
        throw new Error(`Comando DynamoDB não suportado no fake: ${nome}`);
    }
  }

  private query(input: any) {
    const indices: Record<string, string> = { GSI1: "gsi1", GSI2: "gsi2", GSI3: "gsi3", GSI4: "gsi4" };
    const prefixo = indices[input.IndexName];
    if (!prefixo) throw new Error(`Índice não suportado: ${input.IndexName}`);
    const [atributo] = String(input.KeyConditionExpression).split(" = ");
    if (atributo !== `${prefixo}pk`) throw new Error(`KeyCondition inesperada: ${input.KeyConditionExpression}`);
    const valor = input.ExpressionAttributeValues[":pk"];
    // GSI3/GSI4 são KEYS_ONLY e sem sort key.
    const somenteChaves = prefixo === "gsi3" || prefixo === "gsi4";
    const todos = [...this.itens.values()]
      .filter((item) => item[`${prefixo}pk`] === valor)
      .sort((a, b) => (somenteChaves
        ? chaveItem(a as { pk: string; sk: string }).localeCompare(chaveItem(b as { pk: string; sk: string }))
        : String(a[`${prefixo}sk`]).localeCompare(String(b[`${prefixo}sk`]))))
      .map((item) => (somenteChaves ? { pk: item.pk, sk: item.sk, [`${prefixo}pk`]: valor } : item));
    const inicio = Number(input.ExclusiveStartKey?.__offset || 0);
    const pagina = todos.slice(inicio, inicio + this.tamanhoPagina);
    const proximo = inicio + this.tamanhoPagina;
    return {
      Items: clonar(pagina),
      LastEvaluatedKey: proximo < todos.length ? { __offset: proximo } : undefined,
    };
  }

  private update(input: any) {
    const chave = chaveItem(input.Key);
    const valores = input.ExpressionAttributeValues;
    const expressao = String(input.UpdateExpression);
    const atual: Item = this.itens.get(chave) ?? { ...input.Key };
    if (expressao === "SET payload = :payload") {
      atual.payload = clonar(valores[":payload"]);
    } else if (expressao.includes("#seq = if_not_exists(#seq, :zero) + :one")) {
      atual.seq = (atual.seq ?? valores[":zero"]) + valores[":one"];
      atual.dataKey ??= valores[":dk"];
      atual.dataOs = valores[":dos"];
      atual.empresa = valores[":emp"];
      atual.ultimoRelatorioId = valores[":rid"];
      atual.updatedAt = valores[":now"];
      atual.createdAt ??= valores[":now"];
      atual.entityType = valores[":et"];
      atual.collection = valores[":col"];
      atual.id = valores[":id"];
      atual.gsi1pk = valores[":g1pk"];
      atual.gsi1sk = valores[":g1sk"];
      atual.source = valores[":src"];
      atual.mongoId ??= valores[":id"];
    } else if (expressao === "ADD tentativas :um SET #ttl = :exp, entityType = :et") {
      atual.tentativas = (atual.tentativas ?? 0) + valores[":um"];
      atual[input.ExpressionAttributeNames["#ttl"]] = valores[":exp"];
      atual.entityType = valores[":et"];
    } else {
      throw new Error(`UpdateExpression não suportada no fake: ${expressao}`);
    }
    this.itens.set(chave, clonar(atual));
    return { Attributes: clonar(atual) };
  }
}

export const dynamo = new DynamoFake();

export const ses = {
  enviados: [] as any[],
  falhar: false,
};

export function mockClienteDynamo() {
  return {
    obterDocClient: () => dynamo,
    obterTabelaRelatorios: () => "TabelaTeste",
  };
}

export function mockPresigner() {
  return {
    getSignedUrl: async (_cliente: unknown, command: { constructor: { name: string }; input: { Key: string } }) =>
      `https://assinado.teste/${command.input.Key}?${command.constructor.name === "PutObjectCommand" ? "put" : "get"}`,
  };
}

export function mockSes() {
  class SendEmailCommand {
    constructor(public input: unknown) {}
  }
  class SESv2Client {
    async send(command: SendEmailCommand) {
      if (ses.falhar) throw new Error("SES indisponível");
      ses.enviados.push(command.input);
      return {};
    }
  }
  return { SESv2Client, SendEmailCommand };
}

export function resetarHarness() {
  dynamo.limpar();
  ses.enviados = [];
  ses.falhar = false;
}

const colecoes: Record<string, string> = {
  usuario: "fumigacao_usuarios",
  empresa: "fumigacao_empresas",
  cliente: "fumigacao_clientes",
  funcionario: "fumigacao_funcionarios",
  cadastro_global: "fumigacao_cadastros_globais",
  os_counter: "fumigacao_os_counters",
  relatorio: "fumigacao_relatorios",
  pacote_compartilhamento: "fumigacao_pacotes_compartilhamento",
};

/**
 * Espelho de `indicesToken` da API (importar de src aqui criaria ciclo com o vi.mock do cliente DynamoDB).
 */
function indicesToken(tipo: string, doc: Item): Item {
  const indices: Item = {};
  const compartilhamento = tipo === "relatorio" ? doc.compartilhamento : tipo === "pacote_compartilhamento" ? doc : null;
  const prefixo = tipo === "relatorio" ? "SHARE" : "PACOTE";
  if (compartilhamento?.ativo) {
    if (compartilhamento.tokenHash) indices.gsi3pk = `${prefixo}#${compartilhamento.tokenHash}`;
    if (compartilhamento.tokenHashLegado) indices.gsi4pk = `${prefixo}#${compartilhamento.tokenHashLegado}`;
  }
  if (tipo === "usuario") {
    if (doc.refreshTokenHash) indices.gsi3pk = `REFRESH#${doc.refreshTokenHash}`;
    if (doc.resetSenhaHash) indices.gsi4pk = `RESET#${doc.resetSenhaHash}`;
  }
  return indices;
}

/** Grava um documento no fake com o mesmo layout de chaves da API. */
export function semearDoc<T extends Record<string, any>>(tipo: string, doc: T): T & { createdAt: string; updatedAt: string } {
  const agora = new Date().toISOString();
  const payload = { createdAt: agora, updatedAt: agora, ...doc };
  const ts = payload.updatedAt || payload.createdAt;
  const item: Item = {
    pk: `ENTITY#${tipo}`,
    sk: `ID#${doc.id}`,
    entityType: tipo,
    collection: colecoes[tipo],
    id: doc.id,
    gsi1pk: `TYPE#${tipo}`,
    gsi1sk: `TS#${ts}#ID#${doc.id}`,
    source: "seed",
    mongoId: doc.id,
    payload,
  };
  if (tipo === "usuario") {
    item.gsi2pk = `EMAIL#${String(doc.email || "").toLowerCase()}`;
    item.gsi2sk = `USER#${doc.id}`;
  }
  if (tipo === "relatorio") {
    item.gsi2pk = `EMPRESA#${doc.empresa || "sem-empresa"}`;
    item.gsi2sk = `TS#${doc.dataTratamento}#ID#${doc.id}`;
  }
  Object.assign(item, indicesToken(tipo, payload));
  dynamo.colocar(item);
  return payload;
}

export const SENHA_PADRAO = "senha-correta-123";
const senhaHashPadrao = bcrypt.hashSync(SENHA_PADRAO, 4);

export function tokenPara(usuario: { id: string; email?: string; nome?: string; role?: string }) {
  return jwt.sign(
    { id: usuario.id, email: usuario.email, nome: usuario.nome, role: usuario.role },
    process.env.JWT_SECRET as string,
    { algorithm: "HS384", expiresIn: "1h", issuer: "fumigation-reports-api", audience: "fumigation-reports-api" },
  );
}

let contadorUsuarios = 0;

export function criarUsuario(parcial: Record<string, any> = {}) {
  contadorUsuarios += 1;
  const id = parcial.id ?? `usuario-${contadorUsuarios}`;
  const usuario = semearDoc("usuario", {
    id,
    nome: `Usuário ${contadorUsuarios}`,
    email: `usuario${contadorUsuarios}@teste.com`,
    senhaHash: senhaHashPadrao,
    role: "admin",
    status: "ativo",
    empresa: "",
    empresas: [],
    tiposControle: [],
    ...parcial,
  });
  return { usuario, token: tokenPara(usuario), auth: { Authorization: `Bearer ${tokenPara(usuario)}` } };
}

let contadorRelatorios = 0;

export function criarRelatorio(parcial: Record<string, any> = {}): Record<string, any> {
  contadorRelatorios += 1;
  return semearDoc("relatorio", {
    id: `rel-${String(contadorRelatorios).padStart(3, "0")}`,
    usuarioId: "usuario-x",
    empresa: "Acme",
    cliente: "Cliente A",
    tipoControle: "Fumigação",
    numeroOs: `OS-010326/${String(contadorRelatorios).padStart(3, "0")}`,
    dataTratamento: "2026-03-01T12:00:00.000Z",
    lotes: [],
    lotesQuantidades: [],
    fotos: [],
    ...parcial,
  });
}

export const hashToken = (token: string) => crypto.createHash("sha3-256").update(token).digest("hex");

export function respostaJson(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
}

let appCache: Express | null = null;

export async function obterApp(): Promise<Express> {
  if (!appCache) {
    const { criarAplicacao } = await import("../../src/app");
    appCache = criarAplicacao();
  }
  return appCache;
}

export async function api() {
  return request(await obterApp());
}
