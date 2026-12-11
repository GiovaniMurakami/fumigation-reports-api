import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  api,
  criarUsuario,
  dynamo,
  hashToken,
  resetarHarness,
  SENHA_PADRAO,
  ses,
  tokenPara,
} from "./harness";

vi.mock("../../src/infra/dynamodb/cliente", async () => (await import("./harness")).mockClienteDynamo());
vi.mock("@aws-sdk/s3-request-presigner", async () => (await import("./harness")).mockPresigner());
vi.mock("@aws-sdk/client-sesv2", async () => (await import("./harness")).mockSes());

beforeEach(() => {
  resetarHarness();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("POST /auth/cadastro", () => {
  it("cria o primeiro usuário como admin ativo com layout DynamoDB de usuário", async () => {
    const res = await (await api())
      .post("/auth/cadastro")
      .send({ nome: " Ana ", email: "ANA@Teste.com", senha: "senha-forte-1" });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      nome: "Ana",
      email: "ana@teste.com",
      role: "admin",
      status: "ativo",
      empresa: "",
      empresas: [],
      tiposControle: [],
      mensagem: "Primeiro usuário criado como admin.",
    });

    const id = res.body.id;
    const item = dynamo.item("usuario", id)!;
    expect(item).toMatchObject({
      pk: "ENTITY#usuario",
      sk: `ID#${id}`,
      entityType: "usuario",
      collection: "fumigacao_usuarios",
      id,
      gsi1pk: "TYPE#usuario",
      gsi1sk: `TS#${item.payload.updatedAt}#ID#${id}`,
      gsi2pk: "EMAIL#ana@teste.com",
      gsi2sk: `USER#${id}`,
      source: "api",
      mongoId: id,
      backedUpAt: item.payload.updatedAt,
    });
    expect(item.payload).toMatchObject({
      id,
      nome: "Ana",
      email: "ana@teste.com",
      role: "admin",
      status: "ativo",
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
    });
    expect(await bcrypt.compare("senha-forte-1", item.payload.senhaHash)).toBe(true);
  });

  it("cria os demais usuários como leitor pendente", async () => {
    criarUsuario();
    const res = await (await api())
      .post("/auth/cadastro")
      .send({ nome: "Bruno", email: "bruno@teste.com", senha: "senha-forte-1" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      role: "leitor",
      status: "pendente",
      mensagem: "Cadastro recebido. Aguarde um admin validar seu acesso.",
    });
  });

  it("e-mail duplicado recebe a mesma resposta de um cadastro novo, sem gravar", async () => {
    const { usuario } = criarUsuario({ email: "dup@teste.com" });
    const http = await api();
    const novo = await http.post("/auth/cadastro").send({ nome: "Novo", email: "novo@teste.com", senha: "senha-forte-1" });
    const res = await http.post("/auth/cadastro").send({ nome: "Dup", email: "DUP@teste.com", senha: "senha-forte-1" });

    expect(res.status).toBe(novo.status);
    expect(Object.keys(res.body).sort()).toEqual(Object.keys(novo.body).sort());
    expect(res.body).toMatchObject({ email: "dup@teste.com", role: "leitor", status: "pendente", mensagem: novo.body.mensagem });
    expect(res.body.id).not.toBe(usuario.id);
    expect(dynamo.docs("usuario").filter((item) => item.email === "dup@teste.com")).toHaveLength(1);
    expect(dynamo.item("usuario", usuario.id)!.payload.nome).toBe(usuario.nome);
  });

  it("limita cadastros por IP com 429", async () => {
    const http = await api();
    for (let i = 0; i < 5; i += 1) {
      expect((await http.post("/auth/cadastro").send({ nome: "Ana", email: `ana${i}@teste.com`, senha: "senha-forte-1" })).status).toBe(201);
    }
    const res = await http.post("/auth/cadastro").send({ nome: "Ana", email: "ana9@teste.com", senha: "senha-forte-1" });
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ mensagem: "Muitas tentativas. Aguarde alguns minutos e tente novamente." });
  });

  it("retorna 400 com erros por campo", async () => {
    const res = await (await api()).post("/auth/cadastro").send({ nome: "A", email: "x", senha: "1" });
    expect(res.status).toBe(400);
    expect(res.body.mensagem).toBe("Dados inválidos.");
    expect(Object.keys(res.body.erros).sort()).toEqual(["email", "nome", "senha"]);
    expect(res.body).toMatchSnapshot();
  });
});

describe("POST /auth/login", () => {
  it("retorna tokens de sessão e grava hash do refresh", async () => {
    const { usuario } = criarUsuario({
      email: "login@teste.com",
      nome: "Login",
      role: "funcionario",
      empresa: "Legada",
      empresas: ["Acme", " Acme "],
      tiposControle: ["Fumigação", ""],
    });

    const res = await (await api()).post("/auth/login").send({ email: "LOGIN@teste.com", senha: SENHA_PADRAO });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      token: expect.any(String),
      refreshToken: expect.any(String),
      refreshTokenExpiraEm: expect.any(String),
      usuario: {
        id: usuario.id,
        nome: "Login",
        email: "login@teste.com",
        role: "funcionario",
        status: "ativo",
        empresa: "Acme",
        empresas: ["Acme", "Legada"],
        tiposControle: ["Fumigação"],
      },
    });

    const decodificado = jwt.decode(res.body.token, { complete: true }) as any;
    expect(decodificado.header.alg).toBe("HS384");
    expect(decodificado.payload).toMatchObject({ id: usuario.id, email: "login@teste.com", nome: "Login", role: "funcionario" });
    expect(decodificado.payload.exp - decodificado.payload.iat).toBe(15 * 60);
    expect(decodificado.payload).toMatchObject({ iss: "fumigation-reports-api", aud: "fumigation-reports-api" });

    const salvo = dynamo.item("usuario", usuario.id)!.payload;
    expect(salvo.refreshTokenHash).toBe(hashToken(res.body.refreshToken));
    expect(salvo.refreshTokenExpiraEm).toBe(res.body.refreshTokenExpiraEm);
    const dias = (new Date(salvo.refreshTokenExpiraEm).getTime() - Date.now()) / 86400000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThanOrEqual(30);
  });

  it("perfil sem role/status falha fechado (leitor pendente)", async () => {
    criarUsuario({ email: "legado@teste.com", role: undefined, status: undefined });
    const res = await (await api()).post("/auth/login").send({ email: "legado@teste.com", senha: SENHA_PADRAO });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ mensagem: "Cadastro aguardando validação de um admin." });
  });

  it("10 falhas por IP ou por e-mail bloqueiam o login com 429", async () => {
    criarUsuario({ email: "alvo@teste.com" });
    const http = await api();
    for (let i = 0; i < 10; i += 1) {
      expect((await http.post("/auth/login").send({ email: "alvo@teste.com", senha: "errada" })).status).toBe(401);
    }
    const bloqueado = await http.post("/auth/login").send({ email: "alvo@teste.com", senha: SENHA_PADRAO });
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body).toEqual({ mensagem: "Muitas tentativas. Aguarde alguns minutos e tente novamente." });
    const contadores = [...dynamo.itens.values()].filter((item) => String(item.pk).startsWith("LIMITE#login:"));
    expect(contadores).toHaveLength(2);
    expect(contadores.every((item) => typeof item.expiraEm === "number" && !String(item.pk).includes("alvo@"))).toBe(true);
  });

  it("valida body, credenciais e status", async () => {
    criarUsuario({ email: "pend@teste.com", status: "pendente", role: "leitor" });
    const http = await api();

    const invalido = await http.post("/auth/login").send({ email: "nao-email" });
    expect(invalido.status).toBe(400);
    expect(invalido.body).toEqual({ mensagem: "E-mail e senha são obrigatórios." });

    const desconhecido = await http.post("/auth/login").send({ email: "nada@teste.com", senha: "x" });
    expect(desconhecido.status).toBe(401);
    expect(desconhecido.body).toEqual({ mensagem: "E-mail ou senha inválidos." });

    const senhaErrada = await http.post("/auth/login").send({ email: "pend@teste.com", senha: "errada" });
    expect(senhaErrada.status).toBe(401);

    const pendente = await http.post("/auth/login").send({ email: "pend@teste.com", senha: SENHA_PADRAO });
    expect(pendente.status).toBe(403);
    expect(pendente.body).toEqual({ mensagem: "Cadastro aguardando validação de um admin." });
  });
});

describe("POST /auth/refresh e /auth/logout", () => {
  async function logar(email: string) {
    const res = await (await api()).post("/auth/login").send({ email, senha: SENHA_PADRAO });
    return res.body as { refreshToken: string; token: string };
  }

  it("rotaciona o refresh token", async () => {
    const { usuario } = criarUsuario({ email: "r@teste.com" });
    const sessao = await logar("r@teste.com");
    const http = await api();

    const res = await http.post("/auth/refresh").send({ refreshToken: sessao.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.usuario.id).toBe(usuario.id);
    expect(res.body.refreshToken).not.toBe(sessao.refreshToken);

    const antigo = await http.post("/auth/refresh").send({ refreshToken: sessao.refreshToken });
    expect(antigo.status).toBe(401);
    expect(antigo.body).toEqual({ mensagem: "Sessão inválida ou expirada." });
  });

  it("valida body, expiração e status", async () => {
    const http = await api();
    const curto = await http.post("/auth/refresh").send({ refreshToken: "curto" });
    expect(curto.status).toBe(400);
    expect(curto.body).toEqual({ mensagem: "Refresh token inválido." });

    const token = "t".repeat(40);
    criarUsuario({ refreshTokenHash: hashToken(token), refreshTokenExpiraEm: "2000-01-01T00:00:00.000Z" });
    const expirado = await http.post("/auth/refresh").send({ refreshToken: token });
    expect(expirado.status).toBe(401);

    const token2 = "p".repeat(40);
    criarUsuario({
      status: "pendente",
      refreshTokenHash: hashToken(token2),
      refreshTokenExpiraEm: new Date(Date.now() + 86400000).toISOString(),
    });
    const pendente = await http.post("/auth/refresh").send({ refreshToken: token2 });
    expect(pendente.status).toBe(403);
    expect(pendente.body).toEqual({ mensagem: "Cadastro aguardando validação de um admin." });
  });

  it("logout limpa o refresh e sempre responde 204", async () => {
    const { usuario } = criarUsuario({ email: "out@teste.com" });
    const sessao = await logar("out@teste.com");
    const http = await api();

    const res = await http.post("/auth/logout").send({ refreshToken: sessao.refreshToken });
    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    const salvo = dynamo.item("usuario", usuario.id)!.payload;
    expect(salvo.refreshTokenHash).toBe("");
    expect(salvo.refreshTokenExpiraEm).toBe(null);

    expect((await http.post("/auth/logout").send({})).status).toBe(204);
    expect((await http.post("/auth/logout").send({ refreshToken: "x".repeat(40) })).status).toBe(204);
  });
});

describe("POST /auth/esqueci-senha e /auth/redefinir-senha", () => {
  const generica = { mensagem: "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha." };

  it("envia e-mail com link e grava hash do token", async () => {
    const { usuario } = criarUsuario({ email: "esq@teste.com", nome: "Esq" });
    const res = await (await api()).post("/auth/esqueci-senha").send({ email: "ESQ@teste.com" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(generica);
    expect(ses.enviados).toHaveLength(1);
    const email = ses.enviados[0];
    expect(email.FromEmailAddress).toBe("noreply@teste.com");
    expect(email.Destination.ToAddresses).toEqual(["esq@teste.com"]);
    expect(email.Content.Simple.Subject.Data).toBe("Redefinição de senha — Bio Safe Pest");
    const texto: string = email.Content.Simple.Body.Text.Data;
    const link = texto.match(/https:\/\/app\.teste\/redefinir-senha\?token=(\S+)/);
    expect(link).toBeTruthy();
    const token = decodeURIComponent(link![1]);
    const salvo = dynamo.item("usuario", usuario.id)!.payload;
    expect(salvo.resetSenhaHash).toBe(hashToken(token));
    const minutos = (new Date(salvo.resetSenhaExpiraEm).getTime() - Date.now()) / 60000;
    expect(minutos).toBeGreaterThan(59);
    expect(minutos).toBeLessThanOrEqual(60);
  });

  it("responde genericamente para e-mail desconhecido ou pendente", async () => {
    criarUsuario({ email: "pend@teste.com", status: "pendente" });
    const http = await api();
    expect((await http.post("/auth/esqueci-senha").send({ email: "nada@teste.com" })).body).toEqual(generica);
    expect((await http.post("/auth/esqueci-senha").send({ email: "pend@teste.com" })).body).toEqual(generica);
    expect(ses.enviados).toHaveLength(0);
  });

  it("valida e-mail e trata falha do SES com 502", async () => {
    criarUsuario({ email: "falha@teste.com" });
    const http = await api();
    const invalido = await http.post("/auth/esqueci-senha").send({ email: "x" });
    expect(invalido.status).toBe(400);
    expect(invalido.body).toEqual({ mensagem: "Informe um e-mail válido." });

    ses.falhar = true;
    const falha = await http.post("/auth/esqueci-senha").send({ email: "falha@teste.com" });
    expect(falha.status).toBe(502);
    expect(falha.body).toEqual({ mensagem: "Não foi possível enviar o e-mail agora. Tente novamente." });
  });

  it("sem SES_FROM_EMAIL não envia mas responde 200", async () => {
    vi.stubEnv("SES_FROM_EMAIL", "");
    criarUsuario({ email: "semfrom@teste.com" });
    const res = await (await api()).post("/auth/esqueci-senha").send({ email: "semfrom@teste.com" });
    expect(res.status).toBe(200);
    expect(ses.enviados).toHaveLength(0);
  });

  it("redefine a senha, limpa tokens e permite novo login", async () => {
    const token = "r".repeat(43);
    const { usuario, auth } = criarUsuario({
      email: "red@teste.com",
      resetSenhaHash: hashToken(token),
      resetSenhaExpiraEm: new Date(Date.now() + 3600000).toISOString(),
      refreshTokenHash: "algum",
      refreshTokenExpiraEm: new Date(Date.now() + 3600000).toISOString(),
    });
    const http = await api();

    const res = await http.post("/auth/redefinir-senha").send({ token, senha: "nova-senha-123" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ mensagem: "Senha atualizada. Você já pode entrar." });
    const salvo = dynamo.item("usuario", usuario.id)!.payload;
    expect(salvo).toMatchObject({ resetSenhaHash: "", resetSenhaExpiraEm: null, refreshTokenHash: "", refreshTokenExpiraEm: null });
    expect(salvo.senhaAlteradaEm).toEqual(expect.any(String));

    dynamo.itens.get(`ENTITY#usuario|ID#${usuario.id}`)!.payload.senhaAlteradaEm = new Date(Date.now() + 5000).toISOString();
    const antigo = await http.get("/usuarios").set(auth);
    expect(antigo.status).toBe(401);
    expect(antigo.body).toEqual({ mensagem: "Sessão inválida ou expirada." });

    expect((await http.post("/auth/login").send({ email: "red@teste.com", senha: "nova-senha-123" })).status).toBe(200);
    const reuso = await http.post("/auth/redefinir-senha").send({ token, senha: "outra-senha-123" });
    expect(reuso.status).toBe(400);
    expect(reuso.body).toEqual({ mensagem: "Link inválido ou expirado. Solicite uma nova redefinição." });
  });

  it("valida body e expiração do token de redefinição", async () => {
    const http = await api();
    const invalido = await http.post("/auth/redefinir-senha").send({ token: "curto", senha: "1" });
    expect(invalido.status).toBe(400);
    expect(invalido.body).toEqual({ mensagem: "Token e nova senha (mín. 8 caracteres) são obrigatórios." });

    const token = "e".repeat(43);
    criarUsuario({ resetSenhaHash: hashToken(token), resetSenhaExpiraEm: "2000-01-01T00:00:00.000Z" });
    const expirado = await http.post("/auth/redefinir-senha").send({ token, senha: "nova-senha-123" });
    expect(expirado.status).toBe(400);
  });
});

describe("autenticação JWT e acesso", () => {
  it("rejeita ausência de token e tokens inválidos", async () => {
    const http = await api();
    const sem = await http.get("/usuarios");
    expect(sem.status).toBe(401);
    expect(sem.body).toEqual({ mensagem: "Autenticação necessária." });

    const lixo = await http.get("/usuarios").set("Authorization", "Bearer lixo");
    expect(lixo.status).toBe(401);
    expect(lixo.body).toEqual({ mensagem: "Sessão inválida ou expirada." });

    const hs256 = jwt.sign({ id: "x" }, process.env.JWT_SECRET as string, { algorithm: "HS256" });
    expect((await http.get("/usuarios").set("Authorization", `Bearer ${hs256}`)).status).toBe(401);
  });

  it("aceita prefixo bearer em minúsculas", async () => {
    const { token } = criarUsuario();
    const res = await (await api()).get("/usuarios").set("Authorization", `bearer ${token}`);
    expect(res.status).toBe(200);
  });

  it("token de usuário inexistente → 401 e pendente → 403", async () => {
    const http = await api();
    const fantasma = tokenPara({ id: "nao-existe" });
    const res = await http.get("/empresas").set("Authorization", `Bearer ${fantasma}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ mensagem: "Sessão inválida ou expirada." });

    const { auth } = criarUsuario({ status: "pendente" });
    const pendente = await http.get("/empresas").set(auth);
    expect(pendente.status).toBe(403);
    expect(pendente.body).toEqual({ mensagem: "Cadastro aguardando validação de um admin." });
  });
});
