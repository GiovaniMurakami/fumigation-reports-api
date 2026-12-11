import { api, criarUsuario, dynamo, resetarHarness } from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const apenasAdmin = { mensagem: "Apenas administradores podem executar esta ação." };

describe("GET /usuarios e /usuarios/pendentes", () => {
  it("lista usuários do mais recente para o mais antigo sem dados sensíveis", async () => {
    const { auth, usuario: admin } = criarUsuario({ nome: "Admin", createdAt: "2026-01-01T00:00:00.000Z" });
    const { usuario: novo } = criarUsuario({ nome: "Novo", role: "leitor", status: "pendente", empresas: ["Acme"], createdAt: "2026-02-01T00:00:00.000Z" });

    const res = await (await api()).get("/usuarios").set(auth);
    expect(res.status).toBe(200);
    expect(res.body.itens.map((item: any) => item.id)).toEqual([novo.id, admin.id]);
    expect(res.body.itens[0]).toEqual({
      id: novo.id,
      nome: "Novo",
      email: novo.email,
      role: "leitor",
      status: "pendente",
      empresa: "Acme",
      empresas: ["Acme"],
      tiposControle: [],
    });

    const pendentes = await (await api()).get("/usuarios/pendentes").set(auth);
    expect(pendentes.body).toEqual({ itens: [res.body.itens[0]] });
  });

  it("exige admin", async () => {
    const { auth } = criarUsuario({ role: "funcionario" });
    const http = await api();
    for (const rota of ["/usuarios", "/usuarios/pendentes"]) {
      const res = await http.get(rota).set(auth);
      expect(res.status).toBe(403);
      expect(res.body).toEqual(apenasAdmin);
    }
  });
});

describe("PATCH /usuarios/:id/validar", () => {
  it("valida usuário com empresas, tipos e perfil", async () => {
    const { auth, usuario: admin } = criarUsuario();
    const { usuario } = criarUsuario({ role: "leitor", status: "pendente" });

    const res = await (await api())
      .patch(`/usuarios/${usuario.id}/validar`)
      .set(auth)
      .send({ empresas: [" Acme ", "Acme", "Beta"], tiposControle: [" Fumigação ", "Fumigação"], role: "funcionario" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        role: "funcionario",
        status: "ativo",
        empresa: "Acme",
        empresas: ["Acme", "Beta"],
        tiposControle: ["Fumigação"],
      },
    });
    const salvo = dynamo.item("usuario", usuario.id)!.payload;
    expect(salvo.validadoPor).toBe(admin.id);
    expect(typeof salvo.validadoEm).toBe("string");
  });

  it("aceita empresa única legada e role padrão leitor", async () => {
    const { auth } = criarUsuario();
    const { usuario } = criarUsuario({ role: "leitor", status: "pendente" });
    const res = await (await api()).patch(`/usuarios/${usuario.id}/validar`).set(auth).send({ empresa: "Acme" });
    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ role: "leitor", empresa: "Acme", empresas: ["Acme"], tiposControle: [] });
  });

  it("valida body, empresa obrigatória para leitor e usuário inexistente", async () => {
    const { auth } = criarUsuario();
    const http = await api();

    const invalido = await http.patch("/usuarios/x/validar").set(auth).send({ role: "chefe" });
    expect(invalido.status).toBe(400);
    expect(invalido.body.mensagem).toBe("Informe empresa e perfil válidos.");
    expect(invalido.body).toMatchSnapshot();

    const semEmpresa = await http.patch("/usuarios/x/validar").set(auth).send({ role: "leitor" });
    expect(semEmpresa.status).toBe(400);
    expect(semEmpresa.body).toEqual({ mensagem: "Usuários com permissão de leitura devem estar vinculados a pelo menos uma empresa." });

    const inexistente = await http.patch("/usuarios/x/validar").set(auth).send({ role: "admin" });
    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual({ mensagem: "Usuário não encontrado." });
  });

  it("exige admin", async () => {
    const { auth } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const res = await (await api()).patch("/usuarios/x/validar").set(auth).send({ role: "admin" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(apenasAdmin);
  });
});

describe("DELETE /usuarios/:id", () => {
  it("recusa excluir a si mesmo e usuário inexistente", async () => {
    const { auth, usuario } = criarUsuario();
    const http = await api();
    const proprio = await http.delete(`/usuarios/${usuario.id}`).set(auth);
    expect(proprio.status).toBe(403);
    expect(proprio.body).toEqual({ mensagem: "Você não pode excluir o próprio usuário." });

    const inexistente = await http.delete("/usuarios/nada").set(auth);
    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual({ mensagem: "Usuário não encontrado." });
  });

  it("exclui pendente (recusa) e ativo", async () => {
    const { auth } = criarUsuario();
    const { usuario: pendente } = criarUsuario({ status: "pendente" });
    const { usuario: ativo } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const r1 = await http.delete(`/usuarios/${pendente.id}`).set(auth);
    expect(r1.status).toBe(200);
    expect(r1.body).toEqual({ mensagem: "Cadastro recusado e usuário excluído.", id: pendente.id });
    expect(dynamo.item("usuario", pendente.id)).toBeUndefined();

    const r2 = await http.delete(`/usuarios/${ativo.id}`).set(auth);
    expect(r2.body).toEqual({ mensagem: "Usuário excluído.", id: ativo.id });
  });

  it("exige admin", async () => {
    const { auth } = criarUsuario({ role: "funcionario" });
    expect((await (await api()).delete("/usuarios/x").set(auth)).status).toBe(403);
  });
});
