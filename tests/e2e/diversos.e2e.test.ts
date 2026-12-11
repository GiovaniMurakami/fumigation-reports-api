import { api, criarUsuario, resetarHarness, respostaJson } from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("health e rota inexistente", () => {
  it("GET /health", async () => {
    const res = await (await api()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("404 padrão", async () => {
    const res = await (await api()).get("/nao-existe");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ mensagem: "Rota não encontrada." });
  });

  it("JSON malformado cai no handler genérico de erro", async () => {
    const res = await (await api())
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send("{invalido");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ mensagem: "Erro interno inesperado." });
  });

  it("CORS só libera as origens configuradas e sem credenciais", async () => {
    const http = await api();
    const permitida = await http.get("/health").set("Origin", "http://localhost:5173");
    expect(permitida.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(permitida.headers).not.toHaveProperty("access-control-allow-credentials");

    const outra = await http.get("/health").set("Origin", "https://qualquer.com");
    expect(outra.headers).not.toHaveProperty("access-control-allow-origin");
  });
});

describe("POST /uploads/url", () => {
  it("gera URL pré-assinada no prefixo do usuário", async () => {
    const { auth, usuario } = criarUsuario({ role: "funcionario" });
    const res = await (await api())
      .post("/uploads/url")
      .set(auth)
      .send({ nome: "foto.PNG", contentType: "image/png", tamanho: 1000 });

    expect(res.status).toBe(200);
    const hoje = new Date().toISOString().slice(0, 10);
    expect(res.body.chave).toMatch(new RegExp(`^fumigacao/${usuario.id}/${hoje}/[0-9a-f-]{36}\\.png$`));
    expect(res.body).toEqual({
      uploadUrl: `https://assinado.teste/${res.body.chave}?put`,
      chave: res.body.chave,
      url: `https://bucket-teste.s3.us-east-1.amazonaws.com/${res.body.chave}`,
    });
  });

  it("usa o nome inteiro como extensão quando não há ponto", async () => {
    const { auth } = criarUsuario();
    const res = await (await api()).post("/uploads/url").set(auth).send({ nome: "foto", contentType: "image/jpeg", tamanho: 1 });
    expect(res.body.chave).toMatch(/\.foto$/);
  });

  it("valida body, perfil de escrita e bucket", async () => {
    const { auth } = criarUsuario();
    const { auth: leitor } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const http = await api();

    const invalido = await http.post("/uploads/url").set(auth).send({ nome: "a.gif", contentType: "image/gif", tamanho: 1 });
    expect(invalido.status).toBe(400);
    expect(invalido.body).toEqual({ mensagem: "Foto inválida. Use JPG, PNG ou WebP de até 10 MB." });

    const grande = await http.post("/uploads/url").set(auth).send({ nome: "a.png", contentType: "image/png", tamanho: 10 * 1024 * 1024 + 1 });
    expect(grande.status).toBe(400);

    const proibido = await http.post("/uploads/url").set(leitor).send({ nome: "a.png", contentType: "image/png", tamanho: 1 });
    expect(proibido.status).toBe(403);
    expect(proibido.body).toEqual({ mensagem: "Seu perfil possui apenas permissão de leitura." });

    vi.stubEnv("AWS_S3_BUCKET", "");
    const semBucket = await http.post("/uploads/url").set(auth).send({ nome: "a.png", contentType: "image/png", tamanho: 1 });
    expect(semBucket.status).toBe(503);
    expect(semBucket.body).toEqual({ mensagem: "Bucket S3 não configurado." });
  });
});

describe("GET /estoque/disponivel", () => {
  it("responde vazio quando a integração não está configurada", async () => {
    vi.stubEnv("ESTOQUE_API_URL", "");
    const { auth } = criarUsuario({ role: "leitor", empresas: ["Acme"] });
    const res = await (await api()).get("/estoque/disponivel").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ itens: [], mensagem: "Integração de estoque não configurada." });
  });

  it("encaminha consulta com Authorization do usuário", async () => {
    vi.stubEnv("ESTOQUE_API_URL", "https://estoque.teste/");
    vi.stubEnv("ESTOQUE_SERVICE_KEY", "chave");
    const fetchMock = vi.fn(async () => respostaJson({ itens: [{ lote: "L1" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { auth } = criarUsuario();

    const res = await (await api()).get("/estoque/disponivel?lote=%20L1%20").set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ itens: [{ lote: "L1" }] });
    expect(fetchMock).toHaveBeenCalledWith("https://estoque.teste/estoque?status=disponivel&lote=L1", {
      headers: { Authorization: auth.Authorization },
    });
  });

  it("propaga erro do estoque e falha de rede", async () => {
    vi.stubEnv("ESTOQUE_API_URL", "https://estoque.teste");
    vi.stubEnv("ESTOQUE_SERVICE_KEY", "chave");
    const { auth } = criarUsuario();
    const http = await api();

    vi.stubGlobal("fetch", vi.fn(async () => respostaJson({ mensagem: "Token do estoque inválido: detalhe interno" }, 403)));
    const proibido = await http.get("/estoque/disponivel").set(auth);
    expect(proibido.status).toBe(403);
    expect(proibido.body).toEqual({ mensagem: "Sem permissão para consultar o estoque." });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("não json", { status: 500 })));
    const semCorpo = await http.get("/estoque/disponivel").set(auth);
    expect(semCorpo.status).toBe(502);
    expect(semCorpo.body).toEqual({ mensagem: "Falha ao consultar estoque." });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede"); }));
    const rede = await http.get("/estoque/disponivel").set(auth);
    expect(rede.status).toBe(502);
    expect(rede.body).toEqual({ mensagem: "Estoque indisponível no momento." });
  });
});

describe("GET /imagens/proxy", () => {
  const base = "https://bucket-teste.s3.us-east-1.amazonaws.com";
  const imagem = (corpo: Uint8Array | string, headers: Record<string, string> = {}, status = 200) =>
    new Response(corpo as BodyInit, { status, headers: { "content-type": "image/png", ...headers } });

  it("valida a URL informada", async () => {
    const http = await api();
    const casos: Array<[string, string]> = [
      ["", "URL de imagem inválida."],
      ["nao-url", "URL de imagem inválida."],
      [`http://bucket-teste.s3.us-east-1.amazonaws.com/fumigacao/a.png`, "A imagem deve pertencer ao bucket autorizado."],
      [`https://outro.s3.us-east-1.amazonaws.com/fumigacao/a.png`, "A imagem deve pertencer ao bucket autorizado."],
      [`${base}/outra/a.png`, "A imagem deve pertencer ao bucket autorizado."],
    ];
    for (const [url, mensagem] of casos) {
      const res = await http.get("/imagens/proxy").query({ url });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ mensagem });
    }
  });

  const dataAmz = (data: Date) => data.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const assinada = (caminho: string, emitida = new Date()) =>
    `${base}${caminho}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIA%2F20260301%2Fus-east-1%2Fs3%2Faws4_request`
    + `&X-Amz-Date=${dataAmz(emitida)}&X-Amz-Expires=3600&X-Amz-SignedHeaders=host&X-Amz-Signature=abc`;

  it("recusa URL sem assinatura ou vencida sem assinar nada nem buscar", async () => {
    const fetchMock = vi.fn(async () => imagem("x"));
    vi.stubGlobal("fetch", fetchMock);
    const http = await api();
    for (const url of [
      `${base}/fumigacao/u1/a.png`,
      `${base}/fumigacao/a.png?X-Amz-Signature=abc`,
      assinada("/fumigacao/a.png", new Date(Date.now() - 2 * 3600 * 1000)),
    ]) {
      const res = await http.get("/imagens/proxy").query({ url });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ mensagem: "Link da imagem inválido ou expirado. Recarregue a página." });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("busca a URL pré-assinada como veio e devolve a imagem com cabeçalhos", async () => {
    const fetchMock = vi.fn(async () => imagem(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchMock);
    const url = assinada("/fumigacao/u1/a%20b.png");
    const res = await (await api()).get("/imagens/proxy").query({ url });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(url, { redirect: "error" });
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toBe("private, max-age=300");
    expect(res.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect([...res.body]).toEqual([1, 2, 3]);
  });

  it("trata respostas inválidas do armazenamento", async () => {
    const http = await api();
    const url = assinada("/fumigacao/a.png");
    const casos: Array<[Response, number, string]> = [
      [imagem("x", {}, 404), 404, "Não foi possível obter a imagem."],
      [imagem("x", {}, 500), 502, "Não foi possível obter a imagem."],
      [new Response("x", { headers: { "content-type": "text/html" } }), 400, "O conteúdo obtido não é uma imagem."],
      [imagem("x", { "content-length": String(11 * 1024 * 1024) }), 413, "Imagem maior que 10 MB."],
      [imagem(""), 413, "Imagem vazia ou maior que 10 MB."],
    ];
    for (const [resposta, status, mensagem] of casos) {
      vi.stubGlobal("fetch", vi.fn(async () => resposta));
      const res = await http.get("/imagens/proxy").query({ url });
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ mensagem });
    }
  });

  it("sem bucket configurado recusa qualquer URL", async () => {
    vi.stubEnv("AWS_S3_BUCKET", "");
    const res = await (await api()).get("/imagens/proxy").query({ url: `${base}/fumigacao/a.png` });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ mensagem: "A imagem deve pertencer ao bucket autorizado." });
  });
});
