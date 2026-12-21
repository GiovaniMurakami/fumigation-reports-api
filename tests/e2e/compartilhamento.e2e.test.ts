import { escopoPacote } from "../../src/dominio/regras/compartilhamento";
import { derivarTokenCompartilhamento } from "../../src/helpers/token";
import { api, criarRelatorio, criarUsuario, dynamo, hashToken, resetarHarness, semearDoc } from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const somenteLeitura = { mensagem: "Seu perfil possui apenas permissão de leitura." };
const tokenDaUrl = (url: string) => url.split("/").pop() as string;
const ESCOPO_ACME = escopoPacote({ empresas: ["Acme"], tiposControle: [] });

describe("compartilhamento de relatório", () => {
  it("cria link público, reutiliza e permite leitura pública", async () => {
    criarRelatorio({ id: "r1", fotos: [{ url: "https://x/a.jpg", chave: "fumigacao/u/a.jpg" }] });
    const { auth } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const res = await http.post("/relatorios/r1/compartilhar").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: expect.stringMatching(/^https:\/\/app\.teste\/compartilhado\/[\w-]{43}$/), reutilizado: false });
    const token = tokenDaUrl(res.body.url);
    expect(token).toBe(derivarTokenCompartilhamento("relatorio", "r1", 1));
    const item = dynamo.item("relatorio", "r1")!;
    expect(item.payload.compartilhamento).toEqual({
      tokenHash: hashToken(token),
      tokenHashLegado: null,
      versao: 1,
      ativo: true,
      criadoEm: expect.any(String),
    });
    expect(item.gsi3pk).toBe(`SHARE#${hashToken(token)}`);

    const novamente = await http.post("/relatorios/r1/compartilhar").set(auth);
    expect(novamente.body).toEqual({ url: res.body.url, reutilizado: true });

    const publico = await http.get(`/publico/relatorios/${token}`);
    expect(publico.status).toBe(200);
    expect(publico.body).toMatchObject({ id: "r1", fotos: [{ url: "https://assinado.teste/fumigacao/u/a.jpg?get" }] });
    expect(publico.body).not.toHaveProperty("compartilhamento");
    expect(publico.body).not.toHaveProperty("usuarioId");
    expect(publico.body).not.toHaveProperty("linkCompartilhamento");
  });

  it("usa localhost como fallback sem PUBLIC_APP_URL", async () => {
    vi.stubEnv("PUBLIC_APP_URL", "");
    criarRelatorio({ id: "r1" });
    const { auth } = criarUsuario();
    const res = await (await api()).post("/relatorios/r1/compartilhar").set(auth);
    expect(res.body.url).toMatch(/^http:\/\/localhost:5173\/compartilhado\//);
  });

  it("revoga link e torna o público indisponível", async () => {
    criarRelatorio({ id: "r1", compartilhamento: { token: "tok", tokenHash: hashToken("tok"), ativo: true, criadoEm: "2026-01-01T00:00:00.000Z" } });
    const { auth } = criarUsuario({ role: "funcionario" });
    const http = await api();
    expect((await http.get("/publico/relatorios/tok")).status).toBe(200);

    const res = await http.delete("/relatorios/r1/compartilhar").set(auth);
    expect(res.status).toBe(204);
    expect(dynamo.item("relatorio", "r1")!.payload.compartilhamento).toEqual({
      tokenHash: null,
      tokenHashLegado: null,
      versao: 1,
      ativo: false,
      criadoEm: "2026-01-01T00:00:00.000Z",
    });
    expect(dynamo.item("relatorio", "r1")).not.toHaveProperty("gsi3pk");
    const publico = await http.get("/publico/relatorios/tok");
    expect(publico.status).toBe(404);
    expect(publico.body).toEqual({ mensagem: "Este compartilhamento não existe ou foi revogado." });
  });

  it("link legado continua abrindo após migrar para o token derivado; novo compartilhamento após revogar muda o link", async () => {
    criarRelatorio({ id: "r1", compartilhamento: { token: "tok", tokenHash: hashToken("tok"), ativo: true, criadoEm: "2026-01-01T00:00:00.000Z" } });
    const { auth } = criarUsuario({ role: "funcionario" });
    const http = await api();

    const migrado = await http.post("/relatorios/r1/compartilhar").set(auth);
    const derivado = derivarTokenCompartilhamento("relatorio", "r1", 1);
    expect(migrado.body).toEqual({ url: `https://app.teste/compartilhado/${derivado}`, reutilizado: true });
    const item = dynamo.item("relatorio", "r1")!;
    expect(item.payload.compartilhamento).not.toHaveProperty("token");
    expect(item).toMatchObject({ gsi3pk: `SHARE#${hashToken(derivado)}`, gsi4pk: `SHARE#${hashToken("tok")}` });
    expect((await http.get("/publico/relatorios/tok")).status).toBe(200);
    expect((await http.get(`/publico/relatorios/${derivado}`)).status).toBe(200);
    expect((await http.get("/relatorios/r1").set(auth)).body.linkCompartilhamento).toBe(`https://app.teste/compartilhado/${derivado}`);

    await http.delete("/relatorios/r1/compartilhar").set(auth);
    expect((await http.get("/publico/relatorios/tok")).status).toBe(404);
    expect((await http.get(`/publico/relatorios/${derivado}`)).status).toBe(404);
    const novo = await http.post("/relatorios/r1/compartilhar").set(auth);
    expect(novo.body.url).toBe(`https://app.teste/compartilhado/${derivarTokenCompartilhamento("relatorio", "r1", 2)}`);
  });

  it("revogar não verifica exclusão (comportamento atual)", async () => {
    criarRelatorio({ id: "r1", excluidoEm: "2026-01-01T00:00:00.000Z" });
    const { auth } = criarUsuario();
    expect((await (await api()).delete("/relatorios/r1/compartilhar").set(auth)).status).toBe(204);
  });

  it("exige escrita e visibilidade", async () => {
    criarRelatorio({ id: "r1" });
    criarRelatorio({ id: "beta", empresa: "Beta" });
    criarRelatorio({ id: "excluido", excluidoEm: "2026-01-01T00:00:00.000Z" });
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const { auth: funcAcme } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const http = await api();

    expect((await http.post("/relatorios/r1/compartilhar").set(leitor)).body).toEqual(somenteLeitura);
    expect((await http.delete("/relatorios/r1/compartilhar").set(leitor)).body).toEqual(somenteLeitura);
    expect((await http.post("/relatorios/beta/compartilhar").set(funcAcme)).status).toBe(404);
    expect((await http.post("/relatorios/excluido/compartilhar").set(funcAcme)).status).toBe(404);
    const revogar = await http.delete("/relatorios/beta/compartilhar").set(funcAcme);
    expect(revogar.status).toBe(404);
    expect(revogar.body).toEqual({ mensagem: "Relatório não encontrado." });
  });
});

describe("pacotes de compartilhamento", () => {
  function semearSemana() {
    criarRelatorio({ id: "lep", tipoControle: "Arm. Feromônio - Lepidópteros", cliente: "Acme", numeroOs: "OS-1", unidadeCliente: "U1", dataTratamento: "2026-03-03T12:00:00.000Z", fotos: [{ chave: "fumigacao/u/capa.jpg", url: "https://x/capa.jpg" }] });
    criarRelatorio({ id: "epd", tipoControle: "Arm. Feromônio - Epdópterus", cliente: "", numeroOs: "OS-2", dataTratamento: "2026-03-04T12:00:00.000Z" });
    criarRelatorio({ id: "fum", tipoControle: "Fumigação", cliente: "Acme", numeroOs: "OS-3", dataTratamento: "2026-03-05T12:00:00.000Z" });
    criarRelatorio({ id: "beta", empresa: "Beta", tipoControle: "Arm. Feromônio - Lepidópteros" });
    criarRelatorio({ id: "excluido", tipoControle: "Arm. Feromônio - Lepidópteros", excluidoEm: "2026-03-06T00:00:00.000Z" });
  }

  it("monta pacote com vários tipos (tiposControle) e usa a lista como rótulo", async () => {
    semearSemana();
    const { auth } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const http = await api();

    const res = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "todos:varios",
      tiposControle: ["Arm. Feromônio - Epdópterus", "Fumigação", "Fumigação", ""],
      relatorioIds: ["lep", "epd", "fum", "beta", "excluido"],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ tipoControle: "Arm. Feromônio - Lepidópteros + Fumigação", total: 3 });
    const publico = await http.get(`/publico/pacotes/${tokenDaUrl(res.body.url)}`);
    expect(publico.body.titulo).toBe("Arm. Feromônio - Lepidópteros + Fumigação");
    expect(publico.body.itens.map((item: { id: string }) => item.id)).toEqual(["lep", "epd", "fum"]);

    const somenteTipos = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "todos:varios",
      tipoControle: "Pacote misto",
      tiposControle: ["Fumigação"],
      relatorioIds: ["lep", "fum"],
    });
    expect(somenteTipos.body).toMatchObject({ tipoControle: "Pacote misto", total: 1 });
  });

  it("monta pacote por tipo (com alias) e o expõe publicamente", async () => {
    semearSemana();
    const { auth, usuario } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const http = await api();

    const res = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: " 2026-W10 ",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Arm. Feromônio - Epdópterus",
      relatorioIds: ["lep", "epd", "fum", "beta", "excluido", "lep", "", null, "nada"],
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      url: expect.stringMatching(/^https:\/\/app\.teste\/pacote\/[\w-]{43}$/),
      weekKey: "2026-W10",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Arm. Feromônio - Lepidópteros",
      cliente: "",
      total: 2,
    });
    const token = tokenDaUrl(res.body.url);
    const pacoteId = `pacote:2026-W10:arm-feromonio-lepidopteros:escopo:${ESCOPO_ACME}`;
    const item = dynamo.item("pacote_compartilhamento", pacoteId)!;
    expect(item).toMatchObject({
      pk: "ENTITY#pacote_compartilhamento",
      sk: `ID#${pacoteId}`,
      gsi1pk: "TYPE#pacote_compartilhamento",
      collection: "fumigacao_pacotes_compartilhamento",
      source: "api",
      gsi3pk: `PACOTE#${hashToken(token)}`,
    });
    expect(token).toBe(derivarTokenCompartilhamento("pacote", pacoteId, 1));
    expect(item.payload).toEqual({
      id: pacoteId,
      weekKey: "2026-W10",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Arm. Feromônio - Lepidópteros",
      cliente: "",
      relatorioIds: ["lep", "epd"],
      tokenHash: hashToken(token),
      tokenHashLegado: null,
      versao: 1,
      ativo: true,
      escopo: ESCOPO_ACME,
      empresas: ["Acme"],
      tiposControleEscopo: [],
      criadoEm: expect.any(String),
      criadoPor: usuario.id,
      atualizadoPor: usuario.id,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(dynamo.item("relatorio", "lep")!.payload.compartilhamento.ativo).toBe(true);
    expect(dynamo.item("relatorio", "fum")!.payload.compartilhamento).toBeUndefined();

    const publico = await http.get(`/publico/pacotes/${token}`);
    expect(publico.status).toBe(200);
    const shareLep = derivarTokenCompartilhamento("relatorio", "lep", 1);
    const shareEpd = derivarTokenCompartilhamento("relatorio", "epd", 1);
    expect(dynamo.item("relatorio", "lep")!.payload.compartilhamento.tokenHash).toBe(hashToken(shareLep));
    expect(publico.body).toEqual({
      weekKey: "2026-W10",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Arm. Feromônio - Lepidópteros",
      cliente: "",
      titulo: "Arm. Feromônio - Lepidópteros",
      total: 2,
      itens: [
        {
          id: "lep",
          numeroOs: "OS-1",
          empresa: "Acme",
          cliente: "Acme",
          unidadeCliente: "U1",
          dataTratamento: "2026-03-03T12:00:00.000Z",
          tipoControle: "Arm. Feromônio - Lepidópteros",
          capa: "https://assinado.teste/fumigacao/u/capa.jpg?get",
          url: `https://app.teste/compartilhado/${shareLep}`,
        },
        {
          id: "epd",
          numeroOs: "OS-2",
          empresa: "Acme",
          cliente: "",
          unidadeCliente: "",
          dataTratamento: "2026-03-04T12:00:00.000Z",
          tipoControle: "Arm. Feromônio - Lepidópteros",
          capa: "",
          url: `https://app.teste/compartilhado/${shareEpd}`,
        },
      ],
    });
  });

  it("reutiliza token e preserva datas/criação ao recompartilhar", async () => {
    semearSemana();
    const { auth } = criarUsuario();
    const http = await api();
    const primeiro = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "2026-W10", inicio: "2026-03-02", fim: "2026-03-08", tipoControle: "Fumigação", relatorioIds: ["fum"],
    });
    const criadoEm = dynamo.item("pacote_compartilhamento", "pacote:2026-W10:fumigacao:escopo:todas")!.payload.criadoEm;

    const segundo = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "2026-W10", tipoControle: "Fumigação", relatorioIds: ["fum"],
    });
    expect(segundo.body).toEqual({ ...primeiro.body });
    expect(dynamo.item("pacote_compartilhamento", "pacote:2026-W10:fumigacao:escopo:todas")!.payload.criadoEm).toBe(criadoEm);
  });

  it("monta pacote por cliente e por tipo+cliente", async () => {
    semearSemana();
    const { auth } = criarUsuario();
    const http = await api();

    const cliente = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "dia:2026-03-03", cliente: "Acme", relatorioIds: ["lep", "epd", "fum"],
    });
    expect(cliente.body).toMatchObject({ tipoControle: "", cliente: "Acme", total: 2, inicio: "", fim: "" });
    expect(dynamo.item("pacote_compartilhamento", "pacote:dia:2026-03-03:cliente:acme:escopo:todas")).toBeDefined();

    const publico = await http.get(`/publico/pacotes/${tokenDaUrl(cliente.body.url)}`);
    expect(publico.body).toMatchObject({ titulo: "Cliente: Acme", tipoControle: "Cliente: Acme", cliente: "Acme", total: 2 });

    const semCliente = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "dia:2026-03-04", cliente: "Sem cliente", relatorioIds: ["lep", "epd"],
    });
    expect(semCliente.body.total).toBe(1);

    const ambos = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "dia:2026-03-03", cliente: "Acme", tipoControle: "Fumigação", relatorioIds: ["lep", "fum"],
    });
    expect(ambos.body).toMatchObject({ tipoControle: "Fumigação", cliente: "Acme", total: 1 });
    expect(dynamo.item("pacote_compartilhamento", "pacote:dia:2026-03-03:fumigacao:cliente:acme:escopo:todas")).toBeDefined();
  });

  it("valida pedido e relatórios", async () => {
    semearSemana();
    const { auth } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    for (const corpo of [{}, { weekKey: "w", relatorioIds: ["lep"] }, { weekKey: "w", tipoControle: "Fumigação" }, { tipoControle: "x", relatorioIds: ["lep"] }]) {
      const res = await http.post("/relatorios/semanais/compartilhar").set(auth).send(corpo);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ mensagem: "Informe a semana/dia, o tipo ou o cliente, e os relatórios do pacote." });
    }

    const nenhum = await http.post("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "w", tipoControle: "Carregamento", relatorioIds: ["lep", "excluido"] });
    expect(nenhum.status).toBe(404);
    expect(nenhum.body).toEqual({ mensagem: "Nenhum relatório válido para montar o pacote." });

    expect((await http.post("/relatorios/semanais/compartilhar").set(leitor).send({})).body).toEqual(somenteLeitura);
  });

  it("revoga pacote por body ou query", async () => {
    semearSemana();
    const { auth } = criarUsuario();
    const http = await api();
    const criado = await http.post("/relatorios/semanais/compartilhar").set(auth).send({
      weekKey: "2026-W10", tipoControle: "Fumigação", relatorioIds: ["fum"],
    });
    const token = tokenDaUrl(criado.body.url);

    const res = await http.delete("/relatorios/semanais/compartilhar?weekKey=2026-W10&tipoControle=Fumigação").set(auth);
    expect(res.status).toBe(204);
    expect(dynamo.item("pacote_compartilhamento", "pacote:2026-W10:fumigacao:escopo:todas")!.payload).toMatchObject({ ativo: false, versao: 2 });
    const publico = await http.get(`/publico/pacotes/${token}`);
    expect(publico.status).toBe(404);
    expect(publico.body).toEqual({ mensagem: "Este pacote não existe ou foi revogado." });

    const cliente = await http.post("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "d", cliente: "Acme", relatorioIds: ["fum"] });
    expect(cliente.status).toBe(200);
    expect((await http.delete("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "d", cliente: "Acme" })).status).toBe(204);
  });

  it("pacotes são isolados por escopo de empresa: sem reaproveitar nem revogar o de outra empresa", async () => {
    semearSemana();
    const { auth: acme } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const { auth: beta } = criarUsuario({ role: "funcionario", empresas: ["Beta"] });
    const http = await api();
    const corpo = { weekKey: "2026-W10", tipoControle: "Arm. Feromônio - Lepidópteros", relatorioIds: ["lep", "beta"] };

    const deAcme = await http.post("/relatorios/semanais/compartilhar").set(acme).send(corpo);
    const deBeta = await http.post("/relatorios/semanais/compartilhar").set(beta).send(corpo);
    expect(deAcme.body.total).toBe(1);
    expect(deBeta.body.total).toBe(1);
    expect(deAcme.body.url).not.toBe(deBeta.body.url);

    const publicoAcme = await http.get(`/publico/pacotes/${tokenDaUrl(deAcme.body.url)}`);
    expect(publicoAcme.body.itens.map((item: any) => item.id)).toEqual(["lep"]);

    expect((await http.delete("/relatorios/semanais/compartilhar").set(beta).send({ weekKey: "2026-W10", tipoControle: corpo.tipoControle })).status).toBe(204);
    expect((await http.get(`/publico/pacotes/${tokenDaUrl(deAcme.body.url)}`)).status).toBe(200);
    expect((await http.get(`/publico/pacotes/${tokenDaUrl(deBeta.body.url)}`)).status).toBe(404);
  });

  it("pacote legado (sem escopo) só é revogado por quem vê todos os relatórios dele", async () => {
    semearSemana();
    semearDoc("pacote_compartilhamento", { id: "pacote:2026-W10:arm-feromonio-lepidopteros", weekKey: "2026-W10", tipoControle: "Arm. Feromônio - Lepidópteros", relatorioIds: ["lep", "beta"], token: "t", tokenHash: hashToken("t"), ativo: true });
    const { auth: acme } = criarUsuario({ role: "funcionario", empresas: ["Acme"] });
    const { auth: admin } = criarUsuario();
    const http = await api();
    const alvo = { weekKey: "2026-W10", tipoControle: "Arm. Feromônio - Lepidópteros" };

    expect((await http.get("/publico/pacotes/t")).status).toBe(200);
    expect((await http.delete("/relatorios/semanais/compartilhar").set(acme).send(alvo)).status).toBe(404);
    expect((await http.get("/publico/pacotes/t")).status).toBe(200);
    expect((await http.delete("/relatorios/semanais/compartilhar").set(admin).send(alvo)).status).toBe(204);
    expect((await http.get("/publico/pacotes/t")).status).toBe(404);
  });

  it("revogação valida pedido e existência", async () => {
    semearDoc("pacote_compartilhamento", { id: "pacote:w:fumigacao", weekKey: "w", tipoControle: "Fumigação", relatorioIds: [], token: "t", tokenHash: hashToken("t"), ativo: true });
    const { auth } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    const invalido = await http.delete("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "w" });
    expect(invalido.status).toBe(400);
    expect(invalido.body).toEqual({ mensagem: "Informe a semana/dia e o tipo ou o cliente do pacote." });

    const inexistente = await http.delete("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "w", cliente: "Nada" });
    expect(inexistente.status).toBe(404);
    expect(inexistente.body).toEqual({ mensagem: "Pacote não encontrado." });

    expect((await http.delete("/relatorios/semanais/compartilhar").set(leitor).send({ weekKey: "w", tipoControle: "Fumigação" })).body).toEqual(somenteLeitura);
    expect((await http.delete("/relatorios/semanais/compartilhar").set(auth).send({ weekKey: "w", tipoControle: "Fumigação" })).status).toBe(204);
  });

  it("pacote público ignora relatórios excluídos e usa título padrão", async () => {
    criarRelatorio({ id: "ok" });
    criarRelatorio({ id: "excluido", excluidoEm: "2026-01-01T00:00:00.000Z" });
    semearDoc("pacote_compartilhamento", { id: "p", weekKey: "w", inicio: "", fim: "", tipoControle: "", relatorioIds: ["ok", "excluido", "sumiu"], token: "t", tokenHash: hashToken("t"), ativo: true });

    const res = await (await api()).get("/publico/pacotes/t");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ titulo: "Pacote de relatórios", tipoControle: "Pacote de relatórios", total: 1 });
    expect(res.body.itens[0].id).toBe("ok");
    expect(dynamo.item("relatorio", "ok")!.payload.compartilhamento.ativo).toBe(true);
    expect((await (await api()).get("/publico/pacotes/desconhecido")).status).toBe(404);
  });
});
