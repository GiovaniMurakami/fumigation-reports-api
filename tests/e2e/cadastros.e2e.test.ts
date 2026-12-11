import { api, criarUsuario, dynamo, resetarHarness, semearDoc } from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const apenasAdmin = { mensagem: "Apenas administradores podem executar esta ação." };

describe("empresas", () => {
  it("GET /empresas ordena e aplica visibilidade por perfil", async () => {
    const zeta = semearDoc("empresa", { id: "e1", nome: "Zeta" });
    semearDoc("empresa", { id: "e2", nome: "Ácaro", unidades: ["U1"], areasSetores: ["A1"], notificacoesEmail: { Fumigação: ["a@b.com"] } });
    semearDoc("empresa", { id: "e3", nome: "Beta" });
    const { auth: admin } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Zeta"] });
    const { auth: leitorSem } = criarUsuario({ role: "leitor" });
    const { auth: funcionario } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const todos = await http.get("/empresas").set(admin);
    expect(todos.status).toBe(200);
    expect(todos.body.itens.map((e: any) => e.nome)).toEqual(["Ácaro", "Beta", "Zeta"]);
    expect(todos.body.itens[2]).toEqual({
      id: "e1",
      nome: "Zeta",
      unidades: [],
      areasSetores: [],
      notificacoesEmail: {},
      createdAt: zeta.createdAt,
      updatedAt: zeta.updatedAt,
    });

    expect((await http.get("/empresas").set(leitor)).body.itens.map((e: any) => e.nome)).toEqual(["Zeta"]);
    expect((await http.get("/empresas").set(leitorSem)).body).toEqual({ itens: [] });
    expect((await http.get("/empresas").set(funcionario)).body.itens).toHaveLength(3);
  });

  it("POST /empresas normaliza e grava", async () => {
    const { auth } = criarUsuario();
    const res = await (await api())
      .post("/empresas")
      .set(auth)
      .send({
        nome: "  Acme  ",
        unidades: [" U1 ", "U1", "U2"],
        areasSetores: ["Silo"],
        notificacoesEmail: { Fumigação: ["A@X.com", "a@x.com"], Vazio: [] },
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      empresa: {
        id: expect.any(String),
        nome: "Acme",
        unidades: ["U1", "U2"],
        areasSetores: ["Silo"],
        notificacoesEmail: { Fumigação: ["a@x.com"] },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    const item = dynamo.item("empresa", res.body.empresa.id)!;
    expect(item).toMatchObject({ pk: "ENTITY#empresa", gsi1pk: "TYPE#empresa", collection: "fumigacao_empresas", source: "api" });
    expect(item.gsi2pk).toBeUndefined();
  });

  it("POST /empresas valida, impede duplicata e exige admin", async () => {
    semearDoc("empresa", { id: "e1", nome: "Acme" });
    const { auth } = criarUsuario();
    const { auth: funcionario } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const invalida = await http.post("/empresas").set(auth).send({ nome: "A" });
    expect(invalida.status).toBe(400);
    expect(invalida.body.mensagem).toBe("Revise os dados da empresa.");
    expect(invalida.body).toMatchSnapshot();

    const duplicada = await http.post("/empresas").set(auth).send({ nome: " Acme " });
    expect(duplicada.status).toBe(409);
    expect(duplicada.body).toEqual({ mensagem: "Empresa já cadastrada." });

    const proibido = await http.post("/empresas").set(funcionario).send({ nome: "Nova" });
    expect(proibido.status).toBe(403);
    expect(proibido.body).toEqual(apenasAdmin);
  });

  it("PUT /empresas/:id atualiza mantendo createdAt", async () => {
    const original = semearDoc("empresa", { id: "e1", nome: "Acme", unidades: ["U1"], createdAt: "2025-01-01T00:00:00.000Z" });
    const { auth } = criarUsuario();
    const http = await api();

    const res = await http.put("/empresas/e1").set(auth).send({ nome: "Acme 2", areasSetores: ["X"] });
    expect(res.status).toBe(200);
    expect(res.body.empresa).toMatchObject({
      id: "e1",
      nome: "Acme 2",
      unidades: [],
      areasSetores: ["X"],
      notificacoesEmail: {},
      createdAt: original.createdAt,
    });

    const inexistente = await http.put("/empresas/nada").set(auth).send({ nome: "Outra" });
    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual({ mensagem: "Empresa não encontrada." });

    const invalida = await http.put("/empresas/e1").set(auth).send({});
    expect(invalida.status).toBe(400);
    expect(invalida.body.mensagem).toBe("Revise os dados da empresa.");
  });
});

describe("cadastros globais", () => {
  it("GET retorna padrão vazio e PUT normaliza assinaturas", async () => {
    const { auth } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    expect((await http.get("/cadastros-globais").set(leitor)).body).toEqual({ cadastro: { id: "global", assinaturas: [] } });

    const assinatura = {
      url: "https://bucket/fumigacao/a.png?X-Amz-Signature=antiga",
      chave: "fumigacao/a.png",
      nome: " Fulano ",
      contentType: "image/png",
    };
    const res = await http
      .put("/cadastros-globais")
      .set(auth)
      .send({ assinaturas: [assinatura, { ...assinatura, id: "fixo", cargo: " Técnico " }] });

    const assinada = "https://assinado.teste/fumigacao/a.png?get";
    expect(res.status).toBe(200);
    expect(dynamo.item("cadastro_global", "global")!.payload.assinaturas.map((item: any) => item.url))
      .toEqual(["https://bucket/fumigacao/a.png", "https://bucket/fumigacao/a.png"]);
    expect(res.body.cadastro).toEqual({
      id: "global",
      assinaturas: [
        { id: expect.any(String), nome: "Fulano", cargo: "", url: assinada, chave: assinatura.chave, contentType: "image/png" },
        { id: "fixo", nome: "Fulano", cargo: "Técnico", url: assinada, chave: assinatura.chave, contentType: "image/png" },
      ],
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect((await http.get("/cadastros-globais").set(leitor)).body).toEqual({ cadastro: res.body.cadastro });
  });

  it("PUT valida e exige admin", async () => {
    const { auth } = criarUsuario();
    const { auth: funcionario } = criarUsuario({ role: "funcionario" });
    const http = await api();
    const invalido = await http.put("/cadastros-globais").set(auth).send({ assinaturas: [{ nome: "x" }] });
    expect(invalido.status).toBe(400);
    expect(invalido.body.mensagem).toBe("Revise os cadastros globais.");
    expect(invalido.body).toMatchSnapshot();
    expect((await http.put("/cadastros-globais").set(funcionario).send({})).status).toBe(403);
  });
});

describe.each([
  { rota: "/funcionarios", tipo: "funcionario", campo: "funcionarios", mensagem: "Revise os funcionários." },
  { rota: "/clientes", tipo: "cliente", campo: "clientes", mensagem: "Revise os clientes." },
])("$rota", ({ rota, tipo, campo, mensagem }) => {
  it("GET lista ativos ordenados", async () => {
    semearDoc(tipo, { id: "1", nome: "Zé", ativo: true });
    semearDoc(tipo, { id: "2", nome: "Ana" });
    semearDoc(tipo, { id: "3", nome: "Inativo", ativo: false });
    const { auth } = criarUsuario({ role: "leitor", empresas: ["Acme"] });

    const res = await (await api()).get(rota).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.itens.map((item: any) => item.nome)).toEqual(["Ana", "Zé"]);
    expect(Object.keys(res.body.itens[0]).sort()).toEqual(["createdAt", "id", "nome", "updatedAt"]);
    expect(Object.keys(res.body.itens[1]).sort()).toEqual(["ativo", "createdAt", "id", "nome", "updatedAt"]);
  });

  it("PUT sincroniza lista por nome", async () => {
    const ana = semearDoc(tipo, { id: "1", nome: "Ana", ativo: true, createdAt: "2025-01-01T00:00:00.000Z" });
    semearDoc(tipo, { id: "2", nome: "Bruno", ativo: true });
    const { auth } = criarUsuario();

    const res = await (await api()).put(rota).set(auth).send({ [campo]: [" Carlos ", "Ana", "Ana"] });
    expect(res.status).toBe(200);
    expect(res.body.itens).toEqual([
      { id: "1", nome: "Ana", ativo: true, createdAt: ana.createdAt, updatedAt: expect.any(String) },
      { id: expect.any(String), nome: "Carlos", ativo: true, createdAt: expect.any(String), updatedAt: expect.any(String) },
    ]);
    expect(dynamo.item(tipo, "2")!.payload.ativo).toBe(false);
    expect(dynamo.docs(tipo)).toHaveLength(3);
  });

  it("PUT valida e exige admin", async () => {
    const { auth } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();
    const invalido = await http.put(rota).set(auth).send({ [campo]: [""] });
    expect(invalido.status).toBe(400);
    expect(invalido.body.mensagem).toBe(mensagem);
    expect(invalido.body.erros).toHaveProperty(campo);
    expect((await http.put(rota).set(leitor).send({ [campo]: [] })).status).toBe(403);
  });
});
