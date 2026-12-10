import request from "supertest";
import { criarAplicacao } from "../../src/app";
import { assinarTokenAcesso } from "../../src/helpers/jwt";
import { mockRelatorioGateway, mockUsuarioGateway, relatorioFake, usuarioFake } from "../mocks/gateways";

const bearer = (id: string) => ({
  Authorization: `Bearer ${assinarTokenAcesso({ id, email: "a@x.com", nome: "A", role: "admin" })}`,
});

describe("criarAplicacao com gateways injetados", () => {
  it("usa os gateways informados nas rotas e middlewares", async () => {
    const usuario = mockUsuarioGateway();
    const relatorio = mockRelatorioGateway();
    usuario.buscarPorId.mockResolvedValue(usuarioFake({ id: "u1" }));
    relatorio.buscarPorId.mockResolvedValue(relatorioFake({ id: "r1" }));
    const app = criarAplicacao({ repositorios: { usuario, relatorio } });

    const res = await request(app).get("/relatorios/r1").set(bearer("u1"));

    expect(res.status).toBe(200);
    expect(res.body.id).toBe("r1");
    expect(usuario.buscarPorId).toHaveBeenCalledWith("u1");
  });

  it("cadeias de acesso: leitor não escreve, funcionário não administra", async () => {
    const usuario = mockUsuarioGateway();
    usuario.buscarPorId.mockImplementation(async (id) => usuarioFake({ id, role: id === "leitor" ? "leitor" : "funcionario", empresas: ["Acme"] }));
    const app = criarAplicacao({ repositorios: { usuario } });

    const escrita = await request(app).post("/relatorios/r1/compartilhar").set(bearer("leitor"));
    expect(escrita.status).toBe(403);
    expect(escrita.body).toEqual({ mensagem: "Seu perfil possui apenas permissão de leitura." });

    const admin = await request(app).get("/usuarios").set(bearer("funcionario"));
    expect(admin.status).toBe(403);
    expect(admin.body).toEqual({ mensagem: "Apenas administradores podem executar esta ação." });
  });

  it("erro inesperado de um gateway vira 500 genérico (antes a requisição ficava pendente)", async () => {
    const usuario = mockUsuarioGateway();
    const relatorio = mockRelatorioGateway();
    usuario.buscarPorId.mockResolvedValue(usuarioFake());
    relatorio.listar.mockRejectedValue(new Error("DynamoDB fora"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const app = criarAplicacao({ repositorios: { usuario, relatorio } });

    const res = await request(app).get("/relatorios").set(bearer("u1"));

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ mensagem: "Erro interno inesperado." });
  });
});
