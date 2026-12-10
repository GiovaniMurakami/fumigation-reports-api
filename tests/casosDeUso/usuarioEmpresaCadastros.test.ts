import { ListarClientes } from "../../src/casosDeUso/cadastros/listarClientes";
import { SalvarCadastroGlobal } from "../../src/casosDeUso/cadastros/salvarCadastroGlobal";
import { SalvarFuncionarios } from "../../src/casosDeUso/cadastros/salvarFuncionarios";
import { BuscarCadastroGlobal } from "../../src/casosDeUso/cadastros/buscarCadastroGlobal";
import { AtualizarEmpresa } from "../../src/casosDeUso/empresa/atualizarEmpresa";
import { CadastrarEmpresa } from "../../src/casosDeUso/empresa/cadastrarEmpresa";
import { ListarEmpresas } from "../../src/casosDeUso/empresa/listarEmpresas";
import { ExcluirUsuario } from "../../src/casosDeUso/usuario/excluirUsuario";
import { ListarUsuariosPendentes } from "../../src/casosDeUso/usuario/listarUsuariosPendentes";
import { ValidarUsuario } from "../../src/casosDeUso/usuario/validarUsuario";
import {
  capturarErro,
  mockCadastroGateway,
  mockEmpresaGateway,
  mockUsuarioGateway,
  perfilFake,
  usuarioFake,
} from "../mocks/gateways";

describe("ValidarUsuario", () => {
  it("leitor sem empresa → 400 antes de consultar o usuário", async () => {
    const usuarios = mockUsuarioGateway();
    const erro = await capturarErro(ValidarUsuario.criar(usuarios).executar({ id: "u2", adminId: "u1", dados: { role: "leitor" } }));
    expect(erro.status).toBe(400);
    expect(usuarios.buscarPorId).not.toHaveBeenCalled();
  });

  it("ativa o usuário com empresas/tipos normalizados", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "u2", status: "pendente", role: "leitor" }));

    const { usuario } = await ValidarUsuario.criar(usuarios).executar({
      id: "u2",
      adminId: "u1",
      dados: { role: "funcionario", empresas: [" A ", "A", "B"], tiposControle: ["Fumigação", ""] },
    });

    expect(usuario).toMatchObject({ status: "ativo", role: "funcionario", empresa: "A", empresas: ["A", "B"], tiposControle: ["Fumigação"] });
    expect(usuarios.salvar.mock.calls[0][0].validadoPor).toBe("u1");
  });

  it("usuário inexistente → 404", async () => {
    const erro = await capturarErro(ValidarUsuario.criar(mockUsuarioGateway()).executar({ id: "x", adminId: "u1", dados: { role: "admin" } }));
    expect(erro.status).toBe(404);
  });
});

describe("ExcluirUsuario / ListarUsuariosPendentes", () => {
  it("não permite excluir a si mesmo", async () => {
    const erro = await capturarErro(ExcluirUsuario.criar(mockUsuarioGateway()).executar({ id: "u1", adminId: "u1" }));
    expect(erro.message).toBe("Você não pode excluir o próprio usuário.");
  });

  it("mensagem diferente para cadastro pendente recusado", async () => {
    const usuarios = mockUsuarioGateway();
    usuarios.buscarPorId.mockResolvedValue(usuarioFake({ id: "u2", status: "pendente" }));
    expect(await ExcluirUsuario.criar(usuarios).executar({ id: "u2", adminId: "u1" }))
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
    const { itens } = await ListarUsuariosPendentes.criar(usuarios).executar();
    expect(itens.map((item) => item.id)).toEqual(["c", "a"]);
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
    const erro = await capturarErro(AtualizarEmpresa.criar(mockEmpresaGateway()).executar({ id: "x", dados: { nome: "A" } }));
    expect(erro.status).toBe(404);
    expect(erro.message).toBe("Empresa não encontrada.");
  });
});

describe("cadastros", () => {
  it("cadastro global ausente vira lista vazia", async () => {
    expect(await BuscarCadastroGlobal.criar(mockCadastroGateway()).executar())
      .toEqual({ cadastro: { id: "global", assinaturas: [] } });
  });

  it("salvar cadastro global gera ids e apara textos", async () => {
    const cadastros = mockCadastroGateway();
    const { cadastro } = await SalvarCadastroGlobal.criar(cadastros).executar({
      assinaturas: [{ nome: " Fulano ", cargo: " Eng. ", url: "https://x/a.png", chave: "fumigacao/a.png", contentType: "image/png" }],
    });
    expect(cadastro.id).toBe("global");
    expect(cadastro.assinaturas?.[0]).toMatchObject({ nome: "Fulano", cargo: "Eng.", url: "https://x/a.png" });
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
