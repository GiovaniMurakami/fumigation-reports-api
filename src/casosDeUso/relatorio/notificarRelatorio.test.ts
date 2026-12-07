import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
} from "./pastasRelatorios";
import { destinatariosPorTipo, empresaPorNome } from "./notificarRelatorio";

describe("destinatariosPorTipo", () => {
  it("retorna e-mails do tipo normalizado", () => {
    const mapa = {
      [TIPO_FEROMONIO_LEPIDOPTEROS]: ["a@ex.com", "b@ex.com", "A@ex.com"],
      Fumigação: ["fumo@ex.com"],
    };
    assert.deepEqual(
      destinatariosPorTipo(mapa, TIPO_FEROMONIO_EPDOPTERUS),
      ["a@ex.com", "b@ex.com"],
    );
    assert.deepEqual(destinatariosPorTipo(mapa, "Fumigação"), ["fumo@ex.com"]);
  });

  it("retorna vazio sem mapeamento", () => {
    assert.deepEqual(destinatariosPorTipo(undefined, "Fumigação"), []);
    assert.deepEqual(destinatariosPorTipo({}, "Fumigação"), []);
  });
});

describe("empresaPorNome", () => {
  it("localiza empresa ignorando maiúsculas", () => {
    const empresas = [
      { id: "1", nome: "Bio Safe" },
      { id: "2", nome: "Galpex" },
    ];
    assert.equal(empresaPorNome(empresas, " bio safe ")?.id, "1");
    assert.equal(empresaPorNome(empresas, "outra"), null);
  });
});
