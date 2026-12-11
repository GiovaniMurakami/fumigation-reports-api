import bcrypt from "bcryptjs";
import { CadastrarUsuario, MENSAGEM_CADASTRO_RECEBIDO } from "../../src/casosDeUso/auth/cadastrarUsuario";
import { EncerrarSessao } from "../../src/casosDeUso/auth/encerrarSessao";
import { GerarSessao } from "../../src/casosDeUso/auth/gerarSessao";
import { LoginUsuario } from "../../src/casosDeUso/auth/loginUsuario";
import { RedefinirSenha } from "../../src/casosDeUso/auth/redefinirSenha";
import { RenovarSessao } from "../../src/casosDeUso/auth/renovarSessao";
import {
  MENSAGEM_REDEFINICAO_GENERICA,
  SolicitarRedefinicaoSenha,
} from "../../src/casosDeUso/auth/solicitarRedefinicaoSenha";
import { verificarTokenAcesso } from "../../src/helpers/jwt";
import { tokenHash } from "../../src/helpers/token";
import { capturarErro, LimiteTentativasMemoria, mockEmailGateway, mockUsuarioGateway, usuarioFake } from "../mocks/gateways";

const IP = "203.0.113.7";

describe("CadastrarUsuario", () => {
  it("primeiro usuário vira admin ativo", async () => {
    const usuarios = mockUsuarioGateway();
    const saida = await CadastrarUsuario.criar(usuarios, new LimiteTentativasMemoria()).executar({ nome: "Ana", email: "ANA@X.COM", senha: "12345678", ip: IP });

    expect(saida).toMatchObject({ email: "ana@x.com", role: "admin", status: "ativo", mensagem: "Primeiro usuário criado como admin." });
    const salvo = usuarios.salvar.mock.calls[0][0];
    expect(await bcrypt.compare("12345678", salvo.senhaHash)).toBe(true);
    expect(saida).not.toHaveProperty("senhaHash");
  });

  it("demais usuários ficam pendentes como leitor", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.contar.mockResolvedValue(3);
    const saida = await CadastrarUsuario.criar(usuarios, new LimiteTentativasMemoria()).executar({ nome: "Bia", email: "bia@x.com", senha: "12345678", ip: IP });
    expect(saida).toMatchObject({ role: "leitor", status: "pendente" });
  });

  it("e-mail já cadastrado recebe a mesma resposta de sucesso sem gravar nada", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.contar.mockResolvedValue(3);
    const caso = CadastrarUsuario.criar(usuarios, new LimiteTentativasMemoria());
    const novo = await caso.executar({ nome: "Bia", email: "bia@x.com", senha: "12345678", ip: IP });

    usuarios.salvar.mockClear();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ email: "a@x.com", role: "admin", status: "ativo" }));
    const repetido = await caso.executar({ nome: "A", email: "a@x.com", senha: "12345678", ip: IP });

    expect(repetido).toMatchObject({ email: "a@x.com", role: "leitor", status: "pendente", mensagem: MENSAGEM_CADASTRO_RECEBIDO });
    expect(Object.keys(repetido).sort()).toEqual(Object.keys(novo).sort());
    expect(repetido.id).not.toBe("u1");
    expect(usuarios.salvar).not.toHaveBeenCalled();
  });

  it("limita cadastros por IP (429)", async () => {
    const caso = CadastrarUsuario.criar(mockUsuarioGateway(), new LimiteTentativasMemoria());
    for (let i = 0; i < 5; i += 1) {
      await caso.executar({ nome: "Ana", email: `a${i}@x.com`, senha: "12345678", ip: IP });
    }
    const erro = await capturarErro(caso.executar({ nome: "Ana", email: "z@x.com", senha: "12345678", ip: IP }));
    expect(erro.status).toBe(429);
    await expect(caso.executar({ nome: "Ana", email: "z@x.com", senha: "12345678", ip: "198.51.100.1" })).resolves.toBeDefined();
  });
});

describe("LoginUsuario / RenovarSessao", () => {
  const senhaHash = bcrypt.hashSync("senha-certa", 4);

  it("gera sessão com JWT válido e persiste só o hash do refresh token", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ senhaHash }));
    const login = LoginUsuario.criar(usuarios, GerarSessao.criar(usuarios), new LimiteTentativasMemoria());

    const saida = await login.executar({ email: "USUARIA@teste.com", senha: "senha-certa", ip: IP });

    expect(usuarios.buscarPorEmail).toHaveBeenCalledWith("usuaria@teste.com");
    expect(verificarTokenAcesso(saida.token).id).toBe("u1");
    expect(usuarios.salvar.mock.calls[0][0].refreshTokenHash).toBe(tokenHash(saida.refreshToken));
    expect(saida.usuario).not.toHaveProperty("senhaHash");
  });

  it("senha errada → 401; cadastro pendente → 403", async () => {
    const usuarios = mockUsuarioGateway();
    const login = LoginUsuario.criar(usuarios, GerarSessao.criar(usuarios), new LimiteTentativasMemoria());

    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ senhaHash }));
    expect((await capturarErro(login.executar({ email: "a@x.com", senha: "errada", ip: IP }))).status).toBe(401);

    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ senhaHash, status: "pendente" }));
    const pendente = await capturarErro(login.executar({ email: "a@x.com", senha: "senha-certa", ip: IP }));
    expect(pendente.status).toBe(403);
    expect(pendente.message).toBe("Cadastro aguardando validação de um admin.");
  });

  it("e-mail inexistente também passa pelo bcrypt (tempo constante) e responde 401", async () => {
    const usuarios = mockUsuarioGateway();
    const compare = vi.spyOn(bcrypt, "compare");
    const login = LoginUsuario.criar(usuarios, GerarSessao.criar(usuarios), new LimiteTentativasMemoria());

    const erro = await capturarErro(login.executar({ email: "nao@existe.com", senha: "qualquer", ip: IP }));

    expect(erro.status).toBe(401);
    expect(erro.message).toBe("E-mail ou senha inválidos.");
    expect(compare).toHaveBeenCalledWith("qualquer", expect.stringMatching(/^\$2[aby]\$12\$/));
  });

  it("10 falhas na janela bloqueiam por IP e por e-mail (429), inclusive com a senha certa", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ senhaHash }));
    const login = LoginUsuario.criar(usuarios, GerarSessao.criar(usuarios), new LimiteTentativasMemoria());

    for (let i = 0; i < 10; i += 1) {
      expect((await capturarErro(login.executar({ email: "a@x.com", senha: "errada", ip: IP }))).status).toBe(401);
    }
    const bloqueado = await capturarErro(login.executar({ email: "a@x.com", senha: "senha-certa", ip: IP }));
    expect(bloqueado.status).toBe(429);
    expect((await capturarErro(login.executar({ email: "a@x.com", senha: "senha-certa", ip: "198.51.100.9" }))).status).toBe(429);
    expect((await capturarErro(login.executar({ email: "b@x.com", senha: "senha-certa", ip: IP }))).status).toBe(429);
    await expect(login.executar({ email: "b@x.com", senha: "senha-certa", ip: "198.51.100.9" })).resolves.toBeDefined();
  });

  it("renovação busca pelo hash do refresh token", async () => {
    const usuarios = mockUsuarioGateway();
    const renovar = RenovarSessao.criar(usuarios, GerarSessao.criar(usuarios));

    expect((await capturarErro(renovar.executar({ refreshToken: "x" }))).status).toBe(401);
    expect(usuarios.buscarPorRefreshHash).toHaveBeenCalledWith(tokenHash("x"));

    usuarios.buscarPorRefreshHash.mockResolvedValue(usuarioFake());
    const saida = await renovar.executar({ refreshToken: "x" });
    expect(saida.refreshToken).not.toBe("x");
  });
});

describe("EncerrarSessao", () => {
  it("ignora refresh ausente e limpa pelo hash quando informado", async () => {
    const usuarios = mockUsuarioGateway();
    const encerrar = EncerrarSessao.criar(usuarios);
    await encerrar.executar({});
    expect(usuarios.limparRefreshPorHash).not.toHaveBeenCalled();
    await encerrar.executar({ refreshToken: "abc" });
    expect(usuarios.limparRefreshPorHash).toHaveBeenCalledWith(tokenHash("abc"));
  });
});

describe("SolicitarRedefinicaoSenha", () => {
  it("responde genérico sem enviar e-mail quando o usuário não existe ou está pendente", async () => {
    const usuarios = mockUsuarioGateway();
    const email = mockEmailGateway();
    const caso = SolicitarRedefinicaoSenha.criar(usuarios, email, new LimiteTentativasMemoria());

    expect(await caso.executar({ email: "x@x.com", ip: IP })).toEqual({ mensagem: MENSAGEM_REDEFINICAO_GENERICA });
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake({ status: "pendente" }));
    expect(await caso.executar({ email: "y@x.com", ip: IP })).toEqual({ mensagem: MENSAGEM_REDEFINICAO_GENERICA });
    expect(email.enviar).not.toHaveBeenCalled();
  });

  it("grava hash do token e envia link de redefinição", async () => {
    const usuarios = mockUsuarioGateway();
    const email = mockEmailGateway();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake());

    await SolicitarRedefinicaoSenha.criar(usuarios, email, new LimiteTentativasMemoria()).executar({ email: "usuaria@teste.com", ip: IP });

    const salvo = usuarios.salvar.mock.calls[0][0];
    const mensagem = email.enviar.mock.calls[0][0];
    const token = /token=([^"&\s]+)/.exec(mensagem.texto)?.[1] ?? "";
    expect(mensagem.para).toEqual(["usuaria@teste.com"]);
    expect(salvo.resetSenhaHash).toBe(tokenHash(decodeURIComponent(token)));
  });

  it("falha no envio vira 502", async () => {
    const usuarios = mockUsuarioGateway();
    const email = mockEmailGateway();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake());
    email.enviar.mockRejectedValue(new Error("SES fora"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const erro = await capturarErro(SolicitarRedefinicaoSenha.criar(usuarios, email, new LimiteTentativasMemoria()).executar({ email: "a@x.com", ip: IP }));
    expect(erro.status).toBe(502);
  });

  it("intervalo por e-mail responde genérico sem reenviar; excesso por IP vira 429", async () => {
    const usuarios = mockUsuarioGateway();
    const email = mockEmailGateway();
    usuarios.buscarPorEmail.mockResolvedValue(usuarioFake());
    const caso = SolicitarRedefinicaoSenha.criar(usuarios, email, new LimiteTentativasMemoria());

    await caso.executar({ email: "usuaria@teste.com", ip: IP });
    expect(await caso.executar({ email: "USUARIA@teste.com", ip: IP })).toEqual({ mensagem: MENSAGEM_REDEFINICAO_GENERICA });
    expect(email.enviar).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 8; i += 1) await caso.executar({ email: `outro${i}@x.com`, ip: IP });
    expect((await capturarErro(caso.executar({ email: "mais@x.com", ip: IP }))).status).toBe(429);
  });
});

describe("RedefinirSenha", () => {
  it("token inválido → 400", async () => {
    const erro = await capturarErro(RedefinirSenha.criar(mockUsuarioGateway()).executar({ token: "t", senha: "12345678" }));
    expect(erro.status).toBe(400);
    expect(erro.message).toBe("Link inválido ou expirado. Solicite uma nova redefinição.");
  });

  it("troca a senha e invalida reset e refresh", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorResetHash.mockResolvedValue(usuarioFake({ resetSenhaHash: "h", refreshTokenHash: "r" }));

    await RedefinirSenha.criar(usuarios).executar({ token: "t", senha: "nova-senha" });

    const salvo = usuarios.salvar.mock.calls[0][0];
    expect(salvo).toMatchObject({ resetSenhaHash: "", resetSenhaExpiraEm: null, refreshTokenHash: "", refreshTokenExpiraEm: null });
    expect(new Date(String(salvo.senhaAlteradaEm)).getTime()).toBeGreaterThan(Date.now() - 5000);
    expect(await bcrypt.compare("nova-senha", salvo.senhaHash)).toBe(true);
  });
});
