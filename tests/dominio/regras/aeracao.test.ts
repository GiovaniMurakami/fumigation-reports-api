import {
  CHAVE_AERACAO,
  CHAVE_DATA_AERACAO,
  montarDadosAeracao,
  relatorioEstaAerado,
} from "../../../src/dominio/regras/aeracao";

describe("relatorioEstaAerado", () => {
  it("false sem dados", () => {
    expect(relatorioEstaAerado(undefined)).toBe(false);
    expect(relatorioEstaAerado({})).toBe(false);
  });

  it("true para Sim", () => {
    expect(relatorioEstaAerado({ [CHAVE_AERACAO]: "Sim" })).toBe(true);
    expect(relatorioEstaAerado({ [CHAVE_AERACAO]: "aerado" })).toBe(true);
  });
});

describe("montarDadosAeracao", () => {
  it("marca aeração e preserva dados existentes", () => {
    const data = new Date("2026-05-01T15:30:00.000Z");
    const dados = montarDadosAeracao({ Dosagem: "2g" }, data);
    expect(dados.Dosagem).toBe("2g");
    expect(dados[CHAVE_AERACAO]).toBe("Sim");
    expect(dados[CHAVE_DATA_AERACAO]).toBe("2026-05-01T15:30:00.000Z");
  });

  it("aceita data em string ISO", () => {
    const dados = montarDadosAeracao({}, "2026-05-02T10:00:00.000Z");
    expect(dados[CHAVE_DATA_AERACAO]).toBe("2026-05-02T10:00:00.000Z");
  });

  it("rejeita data inválida", () => {
    expect(() => montarDadosAeracao({}, "data-invalida")).toThrow(/data válida/i);
  });
});
