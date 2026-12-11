import { tokenAnteriorATrocaDeSenha } from "../../src/middlewares/express/exigirUsuarioAtivo";

const usuario = (senhaAlteradaEm?: string) => ({ id: "u", nome: "U", email: "u@x.com", senhaHash: "h", role: "admin", status: "ativo", senhaAlteradaEm });

describe("tokenAnteriorATrocaDeSenha", () => {
  it("sem troca de senha registrada aceita qualquer token", () => {
    expect(tokenAnteriorATrocaDeSenha(usuario(), 1)).toBe(false);
    expect(tokenAnteriorATrocaDeSenha(usuario(), undefined)).toBe(false);
  });

  it("recusa token emitido antes da troca ou sem iat; aceita no mesmo segundo ou depois", () => {
    const trocada = usuario("2026-03-01T12:00:00.900Z");
    const segundo = Math.floor(Date.parse("2026-03-01T12:00:00Z") / 1000);
    expect(tokenAnteriorATrocaDeSenha(trocada, segundo - 1)).toBe(true);
    expect(tokenAnteriorATrocaDeSenha(trocada, undefined)).toBe(true);
    expect(tokenAnteriorATrocaDeSenha(trocada, segundo)).toBe(false);
    expect(tokenAnteriorATrocaDeSenha(trocada, segundo + 60)).toBe(false);
  });

  it("data inválida não bloqueia", () => {
    expect(tokenAnteriorATrocaDeSenha(usuario("nao-data"), 1)).toBe(false);
  });
});
