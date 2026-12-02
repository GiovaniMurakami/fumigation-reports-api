import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CHAVE_AERACAO,
  CHAVE_DATA_AERACAO,
  montarDadosAeracao,
  relatorioEstaAerado,
} from "./aeracao";

describe("relatorioEstaAerado", () => {
  it("false sem dados", () => {
    assert.equal(relatorioEstaAerado(undefined), false);
    assert.equal(relatorioEstaAerado({}), false);
  });

  it("true para Sim", () => {
    assert.equal(relatorioEstaAerado({ [CHAVE_AERACAO]: "Sim" }), true);
    assert.equal(relatorioEstaAerado({ [CHAVE_AERACAO]: "aerado" }), true);
  });
});

describe("montarDadosAeracao", () => {
  it("marca aeração e preserva dados existentes", () => {
    const data = new Date("2026-05-01T15:30:00.000Z");
    const dados = montarDadosAeracao({ Dosagem: "2g" }, data);
    assert.equal(dados.Dosagem, "2g");
    assert.equal(dados[CHAVE_AERACAO], "Sim");
    assert.equal(dados[CHAVE_DATA_AERACAO], "2026-05-01T15:30:00.000Z");
  });

  it("aceita data em string ISO", () => {
    const dados = montarDadosAeracao({}, "2026-05-02T10:00:00.000Z");
    assert.equal(dados[CHAVE_DATA_AERACAO], "2026-05-02T10:00:00.000Z");
  });

  it("rejeita data inválida", () => {
    assert.throws(() => montarDadosAeracao({}, "data-invalida"), /data válida/i);
  });
});
