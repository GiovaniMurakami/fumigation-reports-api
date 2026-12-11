import { ListarClientes } from "../../src/casosDeUso/cadastros/listarClientes";
import { SalvarCadastroGlobal } from "../../src/casosDeUso/cadastros/salvarCadastroGlobal";
import { SalvarFuncionarios } from "../../src/casosDeUso/cadastros/salvarFuncionarios";
import { BuscarCadastroGlobal } from "../../src/casosDeUso/cadastros/buscarCadastroGlobal";
import { AtualizarEmpresa } from "../../src/casosDeUso/empresa/atualizarEmpresa";
import { CadastrarEmpresa } from "../../src/casosDeUso/empresa/cadastrarEmpresa";
import { ListarEmpresas } from "../../src/casosDeUso/empresa/listarEmpresas";
import { ExcluirUsuario } from "../../src/casosDeUso/usuario/excluirUsuario";
import { ListarUsuarios } from "../../src/casosDeUso/usuario/listarUsuarios";
import { ListarUsuariosPendentes } from "../../src/casosDeUso/usuario/listarUsuariosPendentes";
import { ValidarUsuario } from "../../src/casosDeUso/usuario/validarUsuario";
import {
  capturarErro,
  mockArmazenamentoGateway,
  mockCadastroGateway,
  mockEmpresaGateway,
  mockUsuarioGateway,
  perfilFake,
  usuarioFake,
} from "../mocks/gateways";

const ADMIN = perfilFake({ id: "u1" });
const ADMIN_ACME = perfilFake({ id: "adm-acme", empresas: ["Acme", "Beta"], empresa: "Acme" });

describe("ValidarUsuario", () => {
  it("leitor sem empresa → 400 antes de consultar o usuário", async () => {
    const usuarios = mockUsuarioGateway();
    const erro = await capturarErro(ValidarUsuario.criar(usuarios).executar({ id: "u2", admin: ADMIN, dados: { role: "leitor" } }));
    expect(erro.status).toBe(400);
    expect(usuarios.buscarPorId).not.toHaveBeenCalled();
  });

  it("ativa o usuário com empresas/tipos normalizados", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "u2", status: "pendente", role: "leitor" }));

    const { usuario } = await ValidarUsuario.criar(usuarios).executar({
      id: "u2",
      admin: ADMIN,
      dados: { role: "funcionario", empresas: [" A ", "A", "B"], tiposControle: ["Fumigação", ""] },
    });

    expect(usuario).toMatchObject({ status: "ativo", role: "funcionario", empresa: "A", empresas: ["A", "B"], tiposControle: ["Fumigação"] });
    expect(usuarios.salvar.mock.calls[0][0].validadoPor).toBe("u1");
  });

  it("usuário inexistente → 404", async () => {
    const erro = await capturarErro(ValidarUsuario.criar(mockUsuarioGateway()).executar({ id: "x", admin: ADMIN, dados: { role: "admin" } }));
    expect(erro.status).toBe(404);
  });

  it("admin não altera o próprio usuário (403)", async () => {
    const usuarios = mockUsuarioGateway();
    const erro = await capturarErro(ValidarUsuario.criar(usuarios).executar({ id: "u1", admin: ADMIN, dados: { role: "leitor", empresas: ["Acme"] } }));
    expect(erro.status).toBe(403);
    expect(usuarios.salvar).not.toHaveBeenCalled();
  });

  describe("admin restrito a empresas", () => {
    const validar = (alvo: ReturnType<typeof usuarioFake> | null, dados: Parameters<ValidarUsuario["executar"]>[0]["dados"]) => {
      const usuarios = mockUsuarioGateway();
      usuarios.buscarPorId.mockResolvedValue(alvo);
      return { usuarios, promessa: ValidarUsuario.criar(usuarios).executar({ id: "u2", admin: ADMIN_ACME, dados }) };
    };

    it("valida pendente dentro das próprias empresas", async () => {
      const { promessa } = validar(usuarioFake({ id: "u2", role: "leitor", status: "pendente" }), { role: "funcionario", empresas: ["Acme"] });
      expect((await promessa).usuario).toMatchObject({ status: "ativo", empresas: ["Acme"] });
    });

    it("não concede admin, acesso global (empresas vazias) nem empresas fora do conjunto", async () => {
      const pendente = () => usuarioFake({ id: "u2", role: "leitor", status: "pendente" });
      for (const dados of [
        { role: "admin" as const, empresas: ["Acme"] },
        { role: "funcionario" as const, empresas: [] },
        { role: "funcionario" as const, empresas: ["Acme", "Outra"] },
      ]) {
        const { usuarios, promessa } = validar(pendente(), dados);
        expect((await capturarErro(promessa)).status).toBe(403);
        expect(usuarios.salvar).not.toHaveBeenCalled();
      }
    });

    it("usuário de outra empresa ou ativo global → 404; outro admin → 403", async () => {
      const dados = { role: "funcionario" as const, empresas: ["Acme"] };
      expect((await capturarErro(validar(usuarioFake({ id: "u2", role: "funcionario", empresas: ["Outra"] }), dados).promessa)).status).toBe(404);
      expect((await capturarErro(validar(usuarioFake({ id: "u2", role: "funcionario", empresas: [] }), dados).promessa)).status).toBe(404);
      expect((await capturarErro(validar(usuarioFake({ id: "u2", role: "admin", empresas: ["Acme"] }), dados).promessa)).status).toBe(403);
    });
  });
});

describe("ExcluirUsuario / ListarUsuarios", () => {
  it("não permite excluir a si mesmo", async () => {
    const erro = await capturarErro(ExcluirUsuario.criar(mockUsuarioGateway()).executar({ id: "u1", admin: ADMIN }));
    expect(erro.status).toBe(403);
    expect(erro.message).toBe("Você não pode excluir o próprio usuário.");
  });

  it("mensagem diferente para cadastro pendente recusado", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "u2", status: "pendente" }));
    expect(await ExcluirUsuario.criar(usuarios).executar({ id: "u2", admin: ADMIN }))
      .toEqual({ mensagem: "Cadastro recusado e usuário excluído.", id: "u2" });
    expect(usuarios.excluir).toHaveBeenCalledWith("u2");
  });

  it("lista só pendentes, mais recentes primeiro", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.listar.mockResolvedValue([
      usuarioFake({ id: "a", status: "pendente", createdAt: "2026-01-01T00:00:00Z" }),
      usuarioFake({ id: "b", status: "ativo", createdAt: "2026-01-03T00:00:00Z" }),
      usuarioFake({ id: "c", status: "pendente", createdAt: "2026-01-02T00:00:00Z" }),
    ]);
    const { itens } = await ListarUsuariosPendentes.criar(usuarios).executar({ admin: ADMIN });
    expect(itens.map((item) => item.id)).toEqual(["c", "a"]);
  });

  it("admin restrito lista e exclui só usuários das suas empresas (e pendentes sem empresa)", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.listar.mockResolvedValue([
      usuarioFake({ id: "acme", role: "leitor", empresas: ["Acme"] }),
      usuarioFake({ id: "misto", role: "leitor", empresas: ["Acme", "Outra"] }),
      usuarioFake({ id: "global", role: "admin", empresas: [] }),
      usuarioFake({ id: "novo", role: "leitor", status: "pendente", empresas: [] }),
    ]);
    const { itens } = await ListarUsuarios.criar(usuarios).executar({ admin: ADMIN_ACME });
    expect(itens.map((item) => item.id).sort()).toEqual(["acme", "novo"]);

    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "global", role: "admin", empresas: [] }));
    expect((await capturarErro(ExcluirUsuario.criar(usuarios).executar({ id: "global", admin: ADMIN_ACME }))).status).toBe(404);
    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "outro-adm", role: "admin", empresas: ["Acme"] }));
    expect((await capturarErro(ExcluirUsuario.criar(usuarios).executar({ id: "outro-adm", admin: ADMIN_ACME }))).status).toBe(403);
    expect(usuarios.excluir).not.toHaveBeenCalled();

    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "acme", role: "leitor", empresas: ["Acme"] }));
    await ExcluirUsuario.criar(usuarios).executar({ id: "acme", admin: ADMIN_ACME });
    expect(usuarios.excluir).toHaveBeenCalledWith("acme");
  });
});

describe("empresas", () => {
  it("lista só empresas visíveis ao perfil, em ordem alfabética", async () => {
    const empresas = mockEmpresaGateway();
    empresas.listar.mockResolvedValue([{ id: "2", nome: "Zeta" }, { id: "1", nome: "Alfa" }, { id: "3", nome: "Beta" }]);
    const { itens } = await ListarEmpresas.criar(empresas).executar({ perfil: perfilFake({ role: "leitor", empresas: ["Zeta", "Alfa"] }) });
    expect(itens.map((item) => item.nome)).toEqual(["Alfa", "Zeta"]);
  });

  it("cadastro com nome repetido → 409", async () => {
    const empresas = mockEmpresaGateway();
    empresas.existePorNome.mockResolvedValue(true);
    const erro = await capturarErro(CadastrarEmpresa.criar(empresas).executar({ nome: " Acme " }));
    expect(erro.status).toBe(409);
    expect(empresas.existePorNome).toHaveBeenCalledWith("Acme");
  });

  it("normaliza listas e e-mails de notificação", async () => {
    const { empresa } = await CadastrarEmpresa.criar(mockEmpresaGateway()).executar({
      nome: " Acme ",
      unidades: ["U1", " U1 ", ""],
      notificacoesEmail: { Fumigação: [" A@X.com ", "a@x.com"], " ": ["b@x.com"] },
    });
    expect(empresa).toMatchObject({ nome: "Acme", unidades: ["U1"], areasSetores: [], notificacoesEmail: { Fumigação: ["a@x.com"] } });
  });

  it("atualizar empresa inexistente → 404", async () => {
    const erro = await capturarErro(AtualizarEmpresa.criar(mockEmpresaGateway()).executar({ id: "x", dados: { nome: "A" }, admin: ADMIN }));
    expect(erro.status).toBe(404);
    expect(erro.message).toBe("Empresa não encontrada.");
  });

  it("admin restrito só atualiza as próprias empresas e não as renomeia", async () => {
    const empresas = mockEmpresaGateway();
    empresas.buscarPorId.mockResolvedValue({ id: "o", nome: "Outra" });
    expect((await capturarErro(AtualizarEmpresa.criar(empresas).executar({ id: "o", dados: { nome: "Outra" }, admin: ADMIN_ACME }))).status).toBe(404);

    empresas.buscarPorId.mockResolvedValue({ id: "a", nome: "Acme" });
    expect((await capturarErro(AtualizarEmpresa.criar(empresas).executar({ id: "a", dados: { nome: "Acme 2" }, admin: ADMIN_ACME }))).status).toBe(403);
    expect(empresas.salvar).not.toHaveBeenCalled();

    const { empresa } = await AtualizarEmpresa.criar(empresas).executar({ id: "a", dados: { nome: "Acme", unidades: ["U1"] }, admin: ADMIN_ACME });
    expect(empresa).toMatchObject({ nome: "Acme", unidades: ["U1"] });
  });
});

describe("cadastros", () => {
  it("cadastro global ausente vira lista vazia", async () => {
    expect(await BuscarCadastroGlobal.criar(mockCadastroGateway(), mockArmazenamentoGateway()).executar())
      .toEqual({ cadastro: { id: "global", assinaturas: [] } });
  });

  it("salvar cadastro global gera ids, apara textos e grava a URL sem assinatura", async () => {
    const cadastros = mockCadastroGateway();
    const { cadastro } = await SalvarCadastroGlobal.criar(cadastros, mockArmazenamentoGateway(true)).executar({
      assinaturas: [{ nome: " Fulano ", cargo: " Eng. ", url: "https://x/a.png?X-Amz-Signature=abc", chave: "fumigacao/a.png", contentType: "image/png" }],
    });
    expect(cadastros.salvarCadastroGlobal.mock.calls[0][0].assinaturas?.[0].url).toBe("https://x/a.png");
    expect(cadastro.id).toBe("global");
    expect(cadastro.assinaturas?.[0]).toMatchObject({ nome: "Fulano", cargo: "Eng.", url: "https://assinado/fumigacao/a.png" });
    expect(cadastro.assinaturas?.[0].id).toEqual(expect.any(String));
  });

  it("listar clientes ignora inativos e ordena", async () => {
    const cadastros = mockCadastroGateway();
    cadastros.listarItens.mockResolvedValue([
      { id: "1", nome: "Zé" },
      { id: "2", nome: "Ana", ativo: true },
      { id: "3", nome: "Bruno", ativo: false },
    ]);
    const { itens } = await ListarClientes.criar(cadastros).executar();
    expect(itens.map((item) => item.nome)).toEqual(["Ana", "Zé"]);
    expect(cadastros.listarItens).toHaveBeenCalledWith("cliente");
  });

  it("salvar funcionários limpa a lista antes de sincronizar", async () => {
    const cadastros = mockCadastroGateway();
    await SalvarFuncionarios.criar(cadastros).executar({ nomes: [" Ana ", "Ana", ""] });
    expect(cadastros.sincronizarItensPorNome).toHaveBeenCalledWith("funcionario", ["Ana"]);
  });
});
