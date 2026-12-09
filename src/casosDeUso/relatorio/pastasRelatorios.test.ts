import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TIPO_FEROMONIO_COLEOPTEROS,
  TIPO_FEROMONIO_COLEOPTERUS,
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
  mesclarPastasAgregadas,
  normalizarTipoControlePasta,
} from "./pastasRelatorios";

describe("normalizarTipoControlePasta", () => {
  it("mapeia Epdópterus para Lepidópteros", () => {
    assert.equal(
      normalizarTipoControlePasta(TIPO_FEROMONIO_EPDOPTERUS),
      TIPO_FEROMONIO_LEPIDOPTEROS,
    );
  });

  it("mapeia Coleopterus para Coleópteros", () => {
    assert.equal(
      normalizarTipoControlePasta(TIPO_FEROMONIO_COLEOPTERUS),
      TIPO_FEROMONIO_COLEOPTEROS,
    );
  });

  it("preserva demais tipos e vazio", () => {
    assert.equal(normalizarTipoControlePasta("Fumigação"), "Fumigação");
    assert.equal(normalizarTipoControlePasta(""), "Relatório de controle");
    assert.equal(normalizarTipoControlePasta(null), "Relatório de controle");
  });
});

describe("mesclarPastasAgregadas", () => {
  it("soma Epdópterus e Lepidópteros na mesma pasta", () => {
    const pastas = mesclarPastasAgregadas([
      {
        tipoControle: TIPO_FEROMONIO_LEPIDOPTEROS,
        total: 40,
        latestDate: "2026-01-10T12:00:00.000Z",
        coverChave: "capa-lepi",
        coverUrl: "https://exemplo/lepi",
      },
      {
        tipoControle: TIPO_FEROMONIO_EPDOPTERUS,
        total: 12,
        latestDate: "2026-03-01T12:00:00.000Z",
        coverChave: "capa-epdo",
        coverUrl: "https://exemplo/epdo",
      },
      {
        tipoControle: "Fumigação",
        total: 5,
        latestDate: "2026-02-01T12:00:00.000Z",
      },
    ]);

    assert.equal(pastas.length, 2);
    assert.deepEqual(pastas[0], {
      tipoControle: TIPO_FEROMONIO_LEPIDOPTEROS,
      total: 52,
      latestDate: "2026-03-01T12:00:00.000Z",
      coverChave: "capa-epdo",
      coverUrl: "https://exemplo/epdo",
    });
    assert.equal(pastas[1].tipoControle, "Fumigação");
    assert.equal(pastas[1].total, 5);
  });

  it("usa capa do grupo mais recente ao mesclar", () => {
    const pastas = mesclarPastasAgregadas([
      {
        tipoControle: TIPO_FEROMONIO_EPDOPTERUS,
        total: 1,
        latestDate: "2025-01-01T00:00:00.000Z",
        coverChave: "antiga",
      },
      {
        tipoControle: TIPO_FEROMONIO_LEPIDOPTEROS,
        total: 2,
        latestDate: "2026-06-01T00:00:00.000Z",
        coverChave: "nova",
        coverUrl: "https://exemplo/nova",
      },
    ]);

    assert.equal(pastas.length, 1);
    assert.equal(pastas[0].total, 3);
    assert.equal(pastas[0].coverChave, "nova");
    assert.equal(pastas[0].coverUrl, "https://exemplo/nova");
  });
});
