import { derivarTokenCompartilhamento } from "../../src/helpers/token";
import {
  api,
  criarRelatorio,
  criarUsuario,
  dynamo,
  hashToken,
  resetarHarness,
  respostaJson,
  semearDoc,
  ses,
} from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

const naoEncontrado = { mensagem: "Relatório não encontrado." };
const apenasAdmin = { mensagem: "Apenas administradores podem executar esta ação." };
const assinada = (chave: string) => `https://assinado.teste/${chave}?get`;

const foto = (usuarioId: string, nome = "a") => ({
  url: `https://bucket-teste.s3.us-east-1.amazonaws.com/fumigacao/${usuarioId}/2026-03-08/${nome}.jpg`,
  chave: `fumigacao/${usuarioId}/2026-03-08/${nome}.jpg`,
  nome: `${nome}.jpg`,
  contentType: "image/jpeg",
});

function ativarEstoque() {
  vi.stubEnv("ESTOQUE_INTEGRACAO_ATIVA", "true");
  vi.stubEnv("ESTOQUE_API_URL", "https://estoque.teste/");
  vi.stubEnv("ESTOQUE_SERVICE_KEY", "chave-servico");
}

describe("POST /relatorios", () => {
  it("cria relatório com OS, lotes, assinaturas e fotos assinadas", async () => {
    const { auth, usuario } = criarUsuario({ role: "funcionario", nome: "Func" });
    const assinatura = { id: "s1", nome: "Fulano", cargo: "", url: "https://x/sig.png", chave: "assinaturas/s1.png", contentType: "image/png" };
    semearDoc("cadastro_global", { id: "global", assinaturas: [assinatura, { ...assinatura, id: "s2" }] });

    const res = await (await api())
      .post("/relatorios")
      .set(auth)
      .send({
        empresa: "Acme",
        tipoControle: "Fumigação",
        dataTratamento: "2026-03-08T15:00:00.000Z",
        cliente: " Cliente A ",
        lotes: ["l-1", "L-1"],
        lotesQuantidades: [{ lote: " l-2 ", quantidade: " 10 " }],
        fotos: [foto(usuario.id)],
        dados: { Dosagem: "2g" },
        assinaturaIds: ["s1", "inexistente"],
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      empresa: "Acme",
      tipoControle: "Fumigação",
      dataTratamento: "2026-03-08T15:00:00.000Z",
      dataInicio: null,
      dataFim: null,
      cliente: "Cliente A",
      lotes: ["L-1", "L-2", "OS-080326/001"],
      lotesQuantidades: [{ lote: "L-2", quantidade: "10" }],
      numeroOs: "OS-080326/001",
      formularioTitulo: "Registro de controle de pragas",
      dados: { Dosagem: "2g" },
      fotos: [{ ...foto(usuario.id), url: assinada(foto(usuario.id).chave) }],
      assinaturas: [{ ...assinatura, url: assinada(assinatura.chave) }],
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });

    const id = res.body.id;
    const item = dynamo.item("relatorio", id)!;
    expect(item).toMatchObject({
      pk: "ENTITY#relatorio",
      sk: `ID#${id}`,
      entityType: "relatorio",
      collection: "fumigacao_relatorios",
      id,
      gsi1pk: "TYPE#relatorio",
      gsi1sk: `TS#${item.payload.updatedAt}#ID#${id}`,
      gsi2pk: "EMPRESA#Acme",
      gsi2sk: `TS#2026-03-08T15:00:00.000Z#ID#${id}`,
      empresa: "Acme",
      tipoControle: "Fumigação",
      usuarioId: usuario.id,
      source: "api",
      mongoId: id,
    });
    expect(item.payload.usuarioId).toBe(usuario.id);
    expect(item.payload.fotos[0].url).toBe(foto(usuario.id).url);

    const contador = dynamo.item("os_counter", "ACME:080326")!;
    expect(contador).toMatchObject({
      pk: "ENTITY#os_counter",
      sk: "ID#ACME:080326",
      seq: 1,
      dataKey: "ACME:080326",
      dataOs: "080326",
      empresa: "Acme",
      ultimoRelatorioId: id,
      entityType: "os_counter",
      collection: "fumigacao_os_counters",
      gsi1pk: "TYPE#os_counter",
      source: "api",
      mongoId: "ACME:080326",
    });
    expect(contador.payload).toMatchObject({ id: "ACME:080326", dataKey: "ACME:080326", dataOs: "080326", empresa: "Acme", seq: 1, ultimoRelatorioId: id });
  });

  it("numera OS sequencialmente por empresa/dia e respeita sequência legada", async () => {
    const { auth } = criarUsuario();
    const http = await api();
    const corpo = (empresa: string, data = "2026-03-08T15:00:00.000Z") => ({ empresa, tipoControle: "Fumigação", dataTratamento: data });

    expect((await http.post("/relatorios").set(auth).send(corpo("Acme"))).body.numeroOs).toBe("OS-080326/001");
    expect((await http.post("/relatorios").set(auth).send(corpo("Acme"))).body.numeroOs).toBe("OS-080326/002");
    expect((await http.post("/relatorios").set(auth).send(corpo("Beta Corp"))).body.numeroOs).toBe("OS-080326/001");
    expect(dynamo.item("os_counter", "BETA-CORP:080326")!.seq).toBe(1);
    // 02:00Z de 09/03 ainda é 08/03 em São Paulo
    expect((await http.post("/relatorios").set(auth).send(corpo("Acme", "2026-03-09T02:00:00.000Z"))).body.numeroOs).toBe("OS-080326/003");

    criarRelatorio({ empresa: "Gama", numeroOs: "OS-080326/007" });
    expect((await http.post("/relatorios").set(auth).send(corpo("Gama"))).body.numeroOs).toBe("OS-080326/008");
  });

  it("resolve empresa conforme perfil", async () => {
    const http = await api();
    const { auth: umaEmpresa } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const res = await http.post("/relatorios").set(umaEmpresa).send({ empresa: "Outra", tipoControle: "Fumigação" });
    expect(res.status).toBe(201);
    expect(res.body.empresa).toBe("Acme");

    const { auth: varias } = criarUsuario({ role: "funcionario", empresas: ["Acme", "Beta"] });
    const ok = await http.post("/relatorios").set(varias).send({ empresa: "Beta", tipoControle: "Fumigação" });
    expect(ok.body.empresa).toBe("Beta");
    const fora = await http.post("/relatorios").set(varias).send({ empresa: "Gama", tipoControle: "Fumigação" });
    expect(fora.status).toBe(400);
    expect(fora.body).toEqual({ mensagem: "Informe a empresa do relatório." });

    const { auth: admin } = criarUsuario();
    const semEmpresa = await http.post("/relatorios").set(admin).send({ tipoControle: "Fumigação" });
    expect(semEmpresa.status).toBe(400);
    expect(semEmpresa.body).toEqual({ mensagem: "Informe a empresa do relatório." });
  });

  it("valida body, fotos, datas e perfil", async () => {
    const { auth, usuario } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    const invalido = await http.post("/relatorios").set(auth).send({ empresa: "Acme" });
    expect(invalido.status).toBe(400);
    expect(invalido.body.mensagem).toBe("Revise os dados do relatório.");
    expect(invalido.body).toMatchSnapshot();

    const fotoAlheia = await http.post("/relatorios").set(auth).send({ empresa: "Acme", tipoControle: "Fumigação", fotos: [foto("outro")] });
    expect(fotoAlheia.status).toBe(400);
    expect(fotoAlheia.body).toEqual({ mensagem: "Uma ou mais evidências não pertencem a este usuário." });

    const datas = await http.post("/relatorios").set(auth).send({
      empresa: "Acme",
      tipoControle: "Fumigação",
      dataInicio: "2026-03-08T10:00:00.000Z",
      dataFim: "2026-03-08T09:00:00.000Z",
      fotos: [foto(usuario.id)],
    });
    expect(datas.status).toBe(400);
    expect(datas.body).toEqual({ mensagem: "A data de fim não pode ser anterior à data de início." });

    const proibido = await http.post("/relatorios").set(leitor).send({ tipoControle: "Fumigação" });
    expect(proibido.status).toBe(403);
    expect(proibido.body).toEqual({ mensagem: "Seu perfil possui apenas permissão de leitura." });
    expect(dynamo.docs("relatorio")).toHaveLength(0);
  });

  it("notifica destinatários da empresa e ativa compartilhamento", async () => {
    semearDoc("empresa", { id: "e1", nome: " acme ", notificacoesEmail: { Fumigação: ["Dest@X.com", "dest@x.com"] } });
    const { auth } = criarUsuario();
    const res = await (await api()).post("/relatorios").set(auth).send({
      empresa: "Acme",
      tipoControle: "Fumigação",
      dataTratamento: "2026-03-08T15:00:00.000Z",
      realizadoPor: "Técnico",
    });

    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty("compartilhamento");
    expect(ses.enviados).toHaveLength(1);
    const email = ses.enviados[0];
    expect(email.Destination.ToAddresses).toEqual(["dest@x.com"]);
    expect(email.Content.Simple.Subject.Data).toBe("Novo relatório Fumigação — OS OS-080326/001");
    const texto: string = email.Content.Simple.Body.Text.Data;
    expect(texto).toContain("Empresa: Acme");
    expect(texto).toContain("Data do tratamento: 08/03/2026");
    expect(texto).toContain("Realizado por: Técnico");
    const token = texto.match(/https:\/\/app\.teste\/compartilhado\/(\S+)/)![1];
    const salvo = dynamo.item("relatorio", res.body.id)!.payload;
    expect(token).toBe(derivarTokenCompartilhamento("relatorio", res.body.id, 1));
    expect(salvo.compartilhamento).toMatchObject({ tokenHash: hashToken(token), ativo: true, versao: 1 });
    expect(salvo.compartilhamento).not.toHaveProperty("token");
  });

  it("falha de e-mail não impede a criação", async () => {
    semearDoc("empresa", { id: "e1", nome: "Acme", notificacoesEmail: { Fumigação: ["a@x.com"] } });
    ses.falhar = true;
    const { auth } = criarUsuario();
    const res = await (await api()).post("/relatorios").set(auth).send({ empresa: "Acme", tipoControle: "Fumigação" });
    expect(res.status).toBe(201);
  });

  it("dá baixa de estoque em carregamentos quando a integração está ativa", async () => {
    ativarEstoque();
    const fetchMock = vi.fn(async () => respostaJson({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { auth, usuario } = criarUsuario({ nome: "Operador" });

    const res = await (await api()).post("/relatorios").set(auth).send({
      empresa: "Acme",
      tipoControle: "Carregamento",
      produto: "Soja",
      lotesQuantidades: [{ lote: "l1", quantidade: "5" }],
    });

    expect(res.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://estoque.teste/integracao/baixa-carregamento", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-estoque-service-key": "chave-servico" },
      body: JSON.stringify({
        relatorioId: res.body.id,
        produto: "Soja",
        lotesQuantidades: [{ lote: "L1", quantidade: "5" }],
        usuarioId: usuario.id,
        usuarioNome: "Operador",
      }),
    });
  });

  it("não chama o estoque sem integração ativa ou sem lotes", async () => {
    const fetchMock = vi.fn(async () => respostaJson({}));
    vi.stubGlobal("fetch", fetchMock);
    const { auth } = criarUsuario();
    const http = await api();
    const corpo = { empresa: "Acme", tipoControle: "Carregamento", lotesQuantidades: [{ lote: "l1", quantidade: "5" }] };
    expect((await http.post("/relatorios").set(auth).send(corpo)).status).toBe(201);

    ativarEstoque();
    expect((await http.post("/relatorios").set(auth).send({ ...corpo, lotesQuantidades: [] })).status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("desfaz o relatório quando a baixa de estoque falha", async () => {
    ativarEstoque();
    const { auth } = criarUsuario();
    const http = await api();
    const corpo = { empresa: "Acme", tipoControle: "Carregamento", lotesQuantidades: [{ lote: "l1", quantidade: "5" }] };

    vi.stubGlobal("fetch", vi.fn(async () => respostaJson({ mensagem: "Saldo insuficiente no lote l1 (detalhe interno)" }, 409)));
    const saldo = await http.post("/relatorios").set(auth).send(corpo);
    expect(saldo.status).toBe(409);
    expect(saldo.body).toEqual({ mensagem: "Não foi possível dar baixa no estoque. Saldo insuficiente ou lote indisponível no estoque." });
    expect(dynamo.docs("relatorio")).toHaveLength(0);

    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 422 })));
    const semMensagem = await http.post("/relatorios").set(auth).send(corpo);
    expect(semMensagem.status).toBe(422);
    expect(semMensagem.body).toEqual({ mensagem: "Não foi possível dar baixa no estoque. Verifique lotes, produto e quantidades." });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede caiu"); }));
    const rede = await http.post("/relatorios").set(auth).send(corpo);
    expect(rede.status).toBe(502);
    expect(rede.body).toEqual({ mensagem: "Não foi possível dar baixa no estoque." });
    expect(dynamo.docs("relatorio")).toHaveLength(0);
  });
});

describe("GET /relatorios (listagem)", () => {
  function semearVinteECinco() {
    for (let i = 1; i <= 25; i += 1) {
      const dia = String(i).padStart(2, "0");
      criarRelatorio({
        id: `r${dia}`,
        dataTratamento: `2026-01-${dia}T12:00:00.000Z`,
        createdAt: `2026-02-${String(26 - i).padStart(2, "0")}T12:00:00.000Z`,
      });
    }
  }

  it("pagina com padrões e devolve itens serializados", async () => {
    semearVinteECinco();
    const { auth } = criarUsuario();
    const res = await (await api()).get("/relatorios").set(auth);

    expect(res.status).toBe(200);
    expect(res.body.paginacao).toEqual({
      pagina: 1,
      limite: 20,
      total: 25,
      totalPaginas: 2,
      temProximaPagina: true,
      temPaginaAnterior: false,
    });
    expect(res.body.itens).toHaveLength(20);
    expect(res.body.itens[0].id).toBe("r25");
    expect(res.body.itens[0]).not.toHaveProperty("usuarioId");
    expect(res.body.itens[0]).not.toHaveProperty("compartilhamento");
  });

  it("aceita aliases, limita e ignora valores inválidos", async () => {
    semearVinteECinco();
    const { auth } = criarUsuario();
    const http = await api();
    const paginacao = async (query: string) => (await http.get(`/relatorios${query}`).set(auth)).body;

    expect((await paginacao("?pagina=2")).itens.map((i: any) => i.id)).toEqual(["r05", "r04", "r03", "r02", "r01"]);
    expect((await paginacao("?page=2&limit=10")).paginacao).toMatchObject({ pagina: 2, limite: 10, totalPaginas: 3, temProximaPagina: true, temPaginaAnterior: true });
    expect((await paginacao("?pagina=1&page=3&limite=10")).paginacao.pagina).toBe(1);
    expect((await paginacao("?limite=500")).paginacao.limite).toBe(100);
    expect((await paginacao("?limite=abc&pagina=0")).paginacao).toMatchObject({ pagina: 1, limite: 20 });
    expect((await paginacao("?limite=2.5&pagina=-1")).paginacao).toMatchObject({ pagina: 1, limite: 20 });
    expect((await paginacao("?limite=5&limite=7")).paginacao.limite).toBe(5);
    const alem = await paginacao("?pagina=9");
    expect(alem.itens).toEqual([]);
    expect(alem.paginacao).toMatchObject({ pagina: 9, temProximaPagina: false, temPaginaAnterior: true });
  });

  it("lista vazia tem uma página", async () => {
    const { auth } = criarUsuario();
    const res = await (await api()).get("/relatorios").set(auth);
    expect(res.body).toEqual({
      itens: [],
      paginacao: { pagina: 1, limite: 20, total: 0, totalPaginas: 1, temProximaPagina: false, temPaginaAnterior: false },
    });
  });

  it("ordena por tratamento (padrão) ou criação", async () => {
    semearVinteECinco();
    const { auth } = criarUsuario();
    const http = await api();
    expect((await http.get("/relatorios?limite=3").set(auth)).body.itens.map((i: any) => i.id)).toEqual(["r25", "r24", "r23"]);
    expect((await http.get("/relatorios?limite=3&ordenar=criados").set(auth)).body.itens.map((i: any) => i.id)).toEqual(["r01", "r02", "r03"]);
    expect((await http.get("/relatorios?limite=3&ordenar=outro").set(auth)).body.itens.map((i: any) => i.id)).toEqual(["r25", "r24", "r23"]);
  });

  it("filtra por lote em vários campos sem diferenciar maiúsculas", async () => {
    criarRelatorio({ id: "lote", lotes: ["ABC-1"] });
    criarRelatorio({ id: "cliente", cliente: "Fazenda abc" });
    criarRelatorio({ id: "quantidade", lotesQuantidades: [{ lote: "X", quantidade: "abc kg" }] });
    criarRelatorio({ id: "placa", placaVeiculo: "ABC1D23" });
    criarRelatorio({ id: "nada" });
    criarRelatorio({ id: "regex", lotes: ["A.C"] });
    const { auth } = criarUsuario();
    const http = await api();

    const ids = async (query: string) => (await http.get(`/relatorios${query}`).set(auth)).body.itens.map((i: any) => i.id).sort();
    expect(await ids("?lote=%20abc%20")).toEqual(["cliente", "lote", "placa", "quantidade"]);
    expect(await ids("?lote=a.c")).toEqual(["regex"]);
  });

  it("filtra por dataOs (YYYY-MM-DD) e ignora formato inválido", async () => {
    criarRelatorio({ id: "a", numeroOs: "OS-080326/001" });
    criarRelatorio({ id: "b", numeroOs: "OS-090326/001" });
    const { auth } = criarUsuario();
    const http = await api();
    expect((await http.get("/relatorios?dataOs=2026-03-08").set(auth)).body.itens.map((i: any) => i.id)).toEqual(["a"]);
    expect((await http.get("/relatorios?dataOs=08/03/2026").set(auth)).body.itens).toHaveLength(2);
  });

  it("filtra por tipoControle incluindo aliases legados", async () => {
    criarRelatorio({ id: "lep", tipoControle: "Arm. Feromônio - Lepidópteros" });
    criarRelatorio({ id: "epd", tipoControle: "Arm. Feromônio - Epdópterus" });
    criarRelatorio({ id: "col", tipoControle: "Arm. Feromônio - Coleópteros" });
    criarRelatorio({ id: "colus", tipoControle: "Arm. Feromônio - Coleopterus" });
    criarRelatorio({ id: "fum", tipoControle: "Fumigação" });
    const { auth } = criarUsuario();
    const http = await api();
    const itens = async (tipo: string) => (await http.get("/relatorios").query({ tipoControle: tipo }).set(auth)).body.itens;

    const lep = await itens("Arm. Feromônio - Lepidópteros");
    expect(lep.map((i: any) => i.id).sort()).toEqual(["epd", "lep"]);
    expect(lep.map((i: any) => i.tipoControle).sort()).toEqual(["Arm. Feromônio - Epdópterus", "Arm. Feromônio - Lepidópteros"]);
    expect((await itens("Arm. Feromônio - Coleópteros")).map((i: any) => i.id).sort()).toEqual(["col", "colus"]);
    expect((await itens("Arm. Feromônio - Epdópterus")).map((i: any) => i.id)).toEqual(["epd"]);
    expect((await itens(" Fumigação ")).map((i: any) => i.id)).toEqual(["fum"]);
  });

  it("aplica visibilidade por empresa/tipo e oculta excluídos", async () => {
    criarRelatorio({ id: "acme-fum", empresa: "Acme", tipoControle: "Fumigação" });
    criarRelatorio({ id: "acme-car", empresa: "Acme", tipoControle: "Carregamento" });
    criarRelatorio({ id: "beta-fum", empresa: "Beta", tipoControle: "Fumigação" });
    criarRelatorio({ id: "excluido", empresa: "Acme", tipoControle: "Fumigação", excluidoEm: "2026-03-01T00:00:00.000Z" });
    const http = await api();
    const ids = async (auth: Record<string, string>) => (await http.get("/relatorios").set(auth)).body.itens.map((i: any) => i.id).sort();

    expect(await ids(criarUsuario().auth)).toEqual(["acme-car", "acme-fum", "beta-fum"]);
    expect(await ids(criarUsuario({ role: "funcionario" }).auth)).toEqual(["acme-car", "acme-fum", "beta-fum"]);
    expect(await ids(criarUsuario({ role: "leitor", empresas: ["Acme"], tiposControle: ["Fumigação"] }).auth)).toEqual(["acme-fum"]);
    expect(await ids(criarUsuario({ role: "leitor" }).auth)).toEqual([]);
    expect(await ids(criarUsuario({ role: "admin", empresa: "Beta" }).auth)).toEqual(["beta-fum"]);
  });

  it("assina fotos e assinaturas e remove _id legado", async () => {
    criarRelatorio({
      id: "r1",
      _id: "mongo-id",
      fotos: [{ url: "https://x/a.jpg", chave: "fumigacao/u/a.jpg", nome: "a.jpg", contentType: "image/jpeg" }],
      assinaturas: [{ id: "s1", url: "https://x/s.png", chave: "assinaturas/s.png" }],
    });
    const { auth } = criarUsuario();
    const http = await api();
    const [item] = (await http.get("/relatorios").set(auth)).body.itens;
    expect(item).not.toHaveProperty("_id");
    expect(item.fotos[0].url).toBe(assinada("fumigacao/u/a.jpg"));
    expect(item.assinaturas[0].url).toBe(assinada("assinaturas/s.png"));

    vi.stubEnv("AWS_S3_BUCKET", "");
    const [semBucket] = (await http.get("/relatorios").set(auth)).body.itens;
    expect(semBucket.fotos[0].url).toBe("https://x/a.jpg");
  });
});

describe("agregações", () => {
  it("GET /relatorios/pastas mescla aliases e assina capas", async () => {
    criarRelatorio({ tipoControle: "Arm. Feromônio - Lepidópteros", dataTratamento: "2026-01-10T12:00:00.000Z", fotos: [{ chave: "c1", url: "https://x/c1" }] });
    criarRelatorio({ tipoControle: "Arm. Feromônio - Epdópterus", dataTratamento: "2026-03-01T12:00:00.000Z", fotos: [{ chave: "c2", url: "https://x/c2" }] });
    criarRelatorio({ tipoControle: "Fumigação", dataTratamento: "2026-02-01T12:00:00.000Z", fotos: [{ chave: "", url: "https://x/u.png" }] });
    criarRelatorio({ tipoControle: "", dataTratamento: "2025-12-01T12:00:00.000Z" });
    const { auth } = criarUsuario();

    const res = await (await api()).get("/relatorios/pastas").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      pastas: [
        { tipoControle: "Arm. Feromônio - Lepidópteros", total: 2, latestDate: "2026-03-01T12:00:00.000Z", cover: assinada("c2") },
        { tipoControle: "Fumigação", total: 1, latestDate: "2026-02-01T12:00:00.000Z", cover: "https://x/u.png" },
        { tipoControle: "Relatório de controle", total: 1, latestDate: "2025-12-01T12:00:00.000Z", cover: "" },
      ],
    });

    const filtrado = await (await api()).get("/relatorios/pastas?tipoControle=Fumigação").set(auth);
    expect(filtrado.body.pastas.map((p: any) => p.tipoControle)).toEqual(["Fumigação"]);
  });

  it("GET /relatorios/semanais monta a árvore semana/empresa/cliente/tipo", async () => {
    criarRelatorio({ id: "r1", empresa: "Acme", cliente: "B", tipoControle: "Fumigação", numeroOs: "OS-030326/001", lotes: ["L1"], produto: "Soja", quantidade: "10", dataTratamento: "2026-03-03T12:00:00.000Z" });
    criarRelatorio({ id: "r2", empresa: "Acme", cliente: "", tipoControle: "Arm. Feromônio - Epdópterus", numeroOs: "OS-040326/001", dataTratamento: "2026-03-04T12:00:00.000Z" });
    const { auth } = criarUsuario();

    const res = await (await api()).get("/relatorios/semanais").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      semanas: [
        {
          weekKey: "2026-W10",
          inicio: "2026-03-02",
          fim: "2026-03-08",
          total: 2,
          empresas: [
            {
              empresa: "Acme",
              total: 2,
              clientes: [
                {
                  cliente: "B",
                  total: 1,
                  tipos: [{
                    tipoControle: "Fumigação",
                    total: 1,
                    lotes: ["L1"],
                    numerosOs: ["OS-030326/001"],
                    produtos: ["Soja"],
                    quantidades: ["10"],
                    primeiraData: "2026-03-03T12:00:00.000Z",
                    ultimaData: "2026-03-03T12:00:00.000Z",
                    ids: ["r1"],
                    itens: [{ id: "r1", numeroOs: "OS-030326/001" }],
                  }],
                },
                {
                  cliente: "Sem cliente",
                  total: 1,
                  tipos: [{
                    tipoControle: "Arm. Feromônio - Lepidópteros",
                    total: 1,
                    lotes: [],
                    numerosOs: ["OS-040326/001"],
                    produtos: [],
                    quantidades: [],
                    primeiraData: "2026-03-04T12:00:00.000Z",
                    ultimaData: "2026-03-04T12:00:00.000Z",
                    ids: ["r2"],
                    itens: [{ id: "r2", numeroOs: "OS-040326/001" }],
                  }],
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("GET /relatorios/diarios usa Carregamento por padrão", async () => {
    criarRelatorio({ id: "c1", tipoControle: "Carregamento", cliente: "Cliente A", numeroOs: "OS-080326/001", dataTratamento: "2026-03-08T15:00:00.000Z" });
    criarRelatorio({ id: "c2", tipoControle: "Carregamento", cliente: "Cliente B", numeroOs: "OS-070326/001", dataTratamento: "2026-03-07T15:00:00.000Z" });
    criarRelatorio({ id: "f1", tipoControle: "Fumigação", dataTratamento: "2026-03-08T15:00:00.000Z" });
    const { auth } = criarUsuario();
    const http = await api();

    const res = await http.get("/relatorios/diarios").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      dias: [
        {
          dayKey: "2026-03-08",
          weekKey: "dia:2026-03-08",
          label: "08/03/2026",
          inicio: "2026-03-08",
          fim: "2026-03-08",
          total: 1,
          clientes: [{
            cliente: "Cliente A",
            total: 1,
            itens: [{ id: "c1", numeroOs: "OS-080326/001", cliente: "Cliente A", dataTratamento: "2026-03-08T15:00:00.000Z" }],
          }],
        },
        {
          dayKey: "2026-03-07",
          weekKey: "dia:2026-03-07",
          label: "07/03/2026",
          inicio: "2026-03-07",
          fim: "2026-03-07",
          total: 1,
          clientes: [{
            cliente: "Cliente B",
            total: 1,
            itens: [{ id: "c2", numeroOs: "OS-070326/001", cliente: "Cliente B", dataTratamento: "2026-03-07T15:00:00.000Z" }],
          }],
        },
      ],
      total: 2,
      tipoControle: "Carregamento",
    });

    const vazio = await http.get("/relatorios/diarios?tipoControle=%20%20").set(auth);
    expect(vazio.body.tipoControle).toBe("Carregamento");
    expect(vazio.body.total).toBe(2);

    const fumigacao = await http.get("/relatorios/diarios").query({ tipoControle: " Fumigação " }).set(auth);
    expect(fumigacao.body).toMatchObject({ total: 1, tipoControle: "Fumigação" });
    expect(fumigacao.body.dias[0].clientes[0].itens[0].id).toBe("f1");

    const lote = await http.get("/relatorios/diarios?lote=cliente%20b").set(auth);
    expect(lote.body.total).toBe(1);
  });

  it("rotas de agregação exigem usuário ativo", async () => {
    const http = await api();
    const { auth } = criarUsuario({ status: "pendente" });
    for (const rota of ["/relatorios", "/relatorios/pastas", "/relatorios/semanais", "/relatorios/diarios"]) {
      const res = await http.get(rota).set(auth);
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /relatorios/:id", () => {
  it("retorna relatório com dados de compartilhamento", async () => {
    const r = criarRelatorio({ id: "r1", compartilhamento: { token: "tok", tokenHash: hashToken("tok"), ativo: true } });
    criarRelatorio({ id: "r2" });
    const { auth } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    const res = await http.get("/relatorios/r1").set(auth);
    expect(res.status).toBe(200);
    const { usuarioId: _u, compartilhamento: _c, ...publico } = r;
    expect(res.body).toEqual({
      ...publico,
      assinaturas: [],
      compartilhamentoAtivo: true,
      linkCompartilhamento: "https://app.teste/compartilhado/tok",
    });

    expect((await http.get("/relatorios/r2").set(auth)).body).toMatchObject({ compartilhamentoAtivo: false, linkCompartilhamento: "" });

    vi.stubEnv("PUBLIC_APP_URL", "");
    expect((await http.get("/relatorios/r1").set(auth)).body).toMatchObject({ compartilhamentoAtivo: true, linkCompartilhamento: "" });
  });

  it("404 para inexistente, excluído ou fora do escopo", async () => {
    criarRelatorio({ id: "excluido", excluidoEm: "2026-01-01T00:00:00.000Z" });
    criarRelatorio({ id: "beta", empresa: "Beta" });
    const { auth } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();
    for (const id of ["nada", "excluido", "beta"]) {
      const res = await http.get(`/relatorios/${id}`).set(auth);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(naoEncontrado);
    }
  });
});

describe("PATCH /relatorios/:id", () => {
  it("atualiza campos de texto, datas e empresa", async () => {
    criarRelatorio({ id: "r1", dataInicio: "2026-03-01T10:00:00.000Z" });
    const { auth } = criarUsuario();

    const res = await (await api()).patch("/relatorios/r1").set(auth).send({
      cliente: "  Novo  ",
      produto: "",
      empresa: "Beta",
      dataTratamento: "2026-03-05T10:00:00.000Z",
      dataInicio: null,
      dados: { Campo: 1 },
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: "r1",
      cliente: "Novo",
      produto: "",
      empresa: "Beta",
      dataTratamento: "2026-03-05T10:00:00.000Z",
      dataInicio: null,
      dados: { Campo: 1 },
    });
    expect(res.body).not.toHaveProperty("usuarioId");
    const item = dynamo.item("relatorio", "r1")!;
    expect(item.gsi2pk).toBe("EMPRESA#Beta");
    expect(item.payload.usuarioId).toBe("usuario-x");
  });

  it("recalcula lotes conforme os campos enviados", async () => {
    const base = { lotes: ["OLD", "OS-010326/001"], lotesQuantidades: [{ lote: "Q1", quantidade: "1" }], numeroOs: "OS-010326/001" };
    criarRelatorio({ id: "a", ...base });
    criarRelatorio({ id: "b", ...base });
    criarRelatorio({ id: "c", ...base });
    criarRelatorio({ id: "d", ...base });
    const { auth } = criarUsuario();
    const http = await api();

    const a = await http.patch("/relatorios/a").set(auth).send({ lotesQuantidades: [{ lote: " q2 ", quantidade: " 5 " }] });
    expect(a.body).toMatchObject({ lotesQuantidades: [{ lote: "Q2", quantidade: "5" }], lotes: ["Q2", "OS-010326/001"] });

    const b = await http.patch("/relatorios/b").set(auth).send({ lotes: ["n1"] });
    expect(b.body.lotes).toEqual(["N1", "Q1", "OS-010326/001"]);

    const c = await http.patch("/relatorios/c").set(auth).send({ numeroOs: "OS-X/9" });
    expect(c.body).toMatchObject({ numeroOs: "OS-X/9", lotes: ["OLD", "OS-010326/001", "Q1", "OS-X/9"] });

    const d = await http.patch("/relatorios/d").set(auth).send({ cliente: "Y" });
    expect(d.body.lotes).toEqual(["OLD", "OS-010326/001"]);
  });

  it("valida empresa, datas e evidências", async () => {
    criarRelatorio({ id: "r1", dataInicio: "2026-03-01T10:00:00.000Z", fotos: [foto("outro", "existente")] });
    const { auth, usuario } = criarUsuario({ empresas: ["Acme", "Beta"] });
    const http = await api();

    const empresa = await http.patch("/relatorios/r1").set(auth).send({ empresa: "Gama" });
    expect(empresa.status).toBe(400);
    expect(empresa.body).toEqual({ mensagem: "Informe uma empresa permitida para o relatório." });

    const datas = await http.patch("/relatorios/r1").set(auth).send({ dataFim: "2026-03-01T09:00:00.000Z" });
    expect(datas.status).toBe(400);
    expect(datas.body).toEqual({ mensagem: "A data de fim não pode ser anterior à data de início." });

    const alheia = await http.patch("/relatorios/r1").set(auth).send({ fotos: [foto("outro", "nova")] });
    expect(alheia.status).toBe(400);
    expect(alheia.body).toEqual({ mensagem: "Uma ou mais evidências não pertencem a este relatório ou usuário." });

    const ok = await http.patch("/relatorios/r1").set(auth).send({ fotos: [foto("outro", "existente"), foto(usuario.id, "nova")] });
    expect(ok.status).toBe(200);
    expect(ok.body.fotos).toHaveLength(2);

    const invalido = await http.patch("/relatorios/r1").set(auth).send({ dataTratamento: "ontem" });
    expect(invalido.status).toBe(400);
    expect(invalido.body.mensagem).toBe("Revise os dados do relatório.");
    expect(invalido.body).toMatchSnapshot();
  });

  it("empresa única do admin prevalece sobre a enviada", async () => {
    criarRelatorio({ id: "r1" });
    const { auth } = criarUsuario({ empresas: ["Acme"] });
    const res = await (await api()).patch("/relatorios/r1").set(auth).send({ empresa: "Gama" });
    expect(res.status).toBe(200);
    expect(res.body.empresa).toBe("Acme");
  });

  it("verifica existência antes do body e exige admin", async () => {
    criarRelatorio({ id: "excluido", excluidoEm: "2026-01-01T00:00:00.000Z" });
    const { auth } = criarUsuario();
    const { auth: funcionario } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const inexistente = await http.patch("/relatorios/nada").set(auth).send({ dataTratamento: "ontem" });
    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual(naoEncontrado);
    expect((await http.patch("/relatorios/excluido").set(auth).send({})).status).toBe(404);

    const proibido = await http.patch("/relatorios/nada").set(funcionario).send({});
    expect(proibido.status).toBe(403);
    expect(proibido.body).toEqual(apenasAdmin);
  });

  it("dá baixa de estoque ao alterar produto/lotes de carregamento", async () => {
    ativarEstoque();
    criarRelatorio({ id: "car", tipoControle: "Carregamento", produto: "Soja", lotesQuantidades: [{ lote: "L1", quantidade: "5" }] });
    const fetchMock = vi.fn(async () => respostaJson({}));
    vi.stubGlobal("fetch", fetchMock);
    const { auth, usuario } = criarUsuario({ nome: "Admin" });
    const http = await api();

    expect((await http.patch("/relatorios/car").set(auth).send({ cliente: "x" })).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();

    expect((await http.patch("/relatorios/car").set(auth).send({ produto: "Milho" })).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith("https://estoque.teste/integracao/baixa-carregamento", expect.objectContaining({
      body: JSON.stringify({
        relatorioId: "car",
        produto: "Milho",
        lotesQuantidades: [{ lote: "L1", quantidade: "5" }],
        usuarioId: usuario.id,
        usuarioNome: "Admin",
      }),
    }));
  });

  it("falha de estoque mantém o relatório salvo e devolve o relatório", async () => {
    ativarEstoque();
    criarRelatorio({ id: "car", tipoControle: "Carregamento", lotesQuantidades: [{ lote: "L1", quantidade: "5" }] });
    vi.stubGlobal("fetch", vi.fn(async () => respostaJson({ mensagem: "Sem saldo" }, 409)));
    const { auth } = criarUsuario();

    const res = await (await api()).patch("/relatorios/car").set(auth).send({ produto: "Milho" });
    expect(res.status).toBe(409);
    expect(res.body.mensagem).toBe("Relatório salvo, mas a baixa de estoque falhou. Saldo insuficiente ou lote indisponível no estoque.");
    expect(res.body.relatorio).toMatchObject({ id: "car", produto: "Milho" });
    expect(res.body.relatorio).not.toHaveProperty("usuarioId");
    expect(Object.keys(res.body).sort()).toEqual(["mensagem", "relatorio"]);
    expect(dynamo.item("relatorio", "car")!.payload.produto).toBe("Milho");
  });
});

describe("DELETE /relatorios/:id e purge", () => {
  it("move para exclusão, revoga compartilhamento e oculta o relatório", async () => {
    criarRelatorio({ id: "r1", compartilhamento: { token: "tok", tokenHash: hashToken("tok"), ativo: true } });
    const { auth } = criarUsuario();
    const http = await api();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await http.delete("/relatorios/r1").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      mensagem: "Relatório movido para exclusão. Será removido definitivamente em 7 dias.",
      id: "r1",
      excluidoEm: expect.any(String),
      excluirApos: expect.any(String),
    });
    const dias = (new Date(res.body.excluirApos).getTime() - new Date(res.body.excluidoEm).getTime()) / 86400000;
    expect(dias).toBe(7);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dynamo.item("relatorio", "r1")!.payload.compartilhamento).toMatchObject({ ativo: false, token: "tok" });

    expect((await http.get("/relatorios/r1").set(auth)).status).toBe(404);
    expect((await http.get("/relatorios").set(auth)).body.itens).toEqual([]);
    expect((await http.get("/publico/relatorios/tok")).status).toBe(404);
    expect((await http.delete("/relatorios/r1").set(auth)).status).toBe(404);
  });

  it("estorna estoque de carregamentos antes de excluir", async () => {
    ativarEstoque();
    criarRelatorio({ id: "car", tipoControle: "Carregamento" });
    const fetchMock = vi.fn(async () => respostaJson({}));
    vi.stubGlobal("fetch", fetchMock);
    const { auth, usuario } = criarUsuario({ nome: "Admin" });

    const res = await (await api()).delete("/relatorios/car").set(auth);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith("https://estoque.teste/integracao/estorno-carregamento", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-estoque-service-key": "chave-servico" },
      body: JSON.stringify({ relatorioId: "car", usuarioId: usuario.id, usuarioNome: "Admin" }),
    });
  });

  it("falha no estorno impede a exclusão", async () => {
    ativarEstoque();
    criarRelatorio({ id: "car", tipoControle: "Carregamento" });
    vi.stubGlobal("fetch", vi.fn(async () => respostaJson({ mensagem: "Estorno recusado" }, 500)));
    const { auth } = criarUsuario();

    const res = await (await api()).delete("/relatorios/car").set(auth);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ mensagem: "Não foi possível estornar o estoque deste carregamento." });
    expect(dynamo.item("relatorio", "car")!.payload.excluidoEm).toBeUndefined();
  });

  it("exige admin e visibilidade", async () => {
    criarRelatorio({ id: "beta", empresa: "Beta" });
    const { auth: funcionario } = criarUsuario({ role: "funcionario" });
    const { auth: adminAcme } = criarUsuario({ empresas: ["Acme"] });
    const http = await api();
    expect((await http.delete("/relatorios/beta").set(funcionario)).body).toEqual(apenasAdmin);
    expect((await http.delete("/relatorios/beta").set(adminAcme)).status).toBe(404);
  });

  it("purge remove apenas relatórios expirados", async () => {
    criarRelatorio({ id: "expirado", excluidoEm: "2026-01-01T00:00:00.000Z", excluirApos: "2026-01-08T00:00:00.000Z" });
    criarRelatorio({ id: "futuro", excluidoEm: "2026-01-01T00:00:00.000Z", excluirApos: "2999-01-08T00:00:00.000Z" });
    criarRelatorio({ id: "ativo" });
    const modulo = await import("../../src/purgeRelatorios");

    expect(await modulo.purgarRelatoriosExpirados(new Date("2026-01-07T00:00:00.000Z"))).toEqual({ analisados: 3, removidos: 0, ids: [] });

    const res = await modulo.handler();
    expect(res).toEqual({ statusCode: 200, body: JSON.stringify({ analisados: 3, removidos: 1, ids: ["expirado"] }) });
    expect(dynamo.item("relatorio", "expirado")).toBeUndefined();
    expect(dynamo.docs("relatorio").map((r) => r.id).sort()).toEqual(["ativo", "futuro"]);
  });
});
