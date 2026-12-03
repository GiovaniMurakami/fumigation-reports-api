import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
} from "./pastasRelatorios";
import {
  fimSemanaFromInicio,
  formatarDataSp,
  montarSemanasRelatorios,
  weekKeyFromWeekStart,
} from "./semanaisRelatorios";

describe("formatarDataSp / week helpers", () => {
  it("formata data no fuso de São Paulo", () => {
    // 2026-03-02 03:00 UTC = 00:00 em SP (UTC-3)
    assert.equal(formatarDataSp("2026-03-02T03:00:00.000Z"), "2026-03-02");
    // 2026-03-02 02:00 UTC = 23:00 do dia anterior em SP
    assert.equal(formatarDataSp("2026-03-02T02:00:00.000Z"), "2026-03-01");
  });

  it("calcula weekKey e fim da semana a partir da segunda", () => {
    // Segunda 02/03/2026
    assert.equal(weekKeyFromWeekStart("2026-03-02T03:00:00.000Z"), "2026-W10");
    assert.equal(fimSemanaFromInicio("2026-03-02T03:00:00.000Z"), "2026-03-08");
  });
});

describe("montarSemanasRelatorios", () => {
  it("agrupa por semana, empresa, cliente e tipo, mesclando alias de feromônio", () => {
    const semanas = montarSemanasRelatorios([
      {
        weekStart: "2026-03-02T03:00:00.000Z",
        empresa: "BioSafe",
        cliente: "Cliente X",
        tipoControle: TIPO_FEROMONIO_LEPIDOPTEROS,
        total: 2,
        lotes: [["L1"], ["L2"]],
        numerosOs: ["OS-030226/001", "OS-040226/002"],
        produtos: ["Soja", ""],
        quantidades: ["10", ""],
        primeiraData: "2026-03-03T12:00:00.000Z",
        ultimaData: "2026-03-04T12:00:00.000Z",
        ids: ["a", "b"],
        itens: [
          { id: "a", numeroOs: "OS-030226/001" },
          { id: "b", numeroOs: "OS-040226/002" },
        ],
      },
      {
        weekStart: "2026-03-02T03:00:00.000Z",
        empresa: "BioSafe",
        cliente: "Cliente X",
        tipoControle: TIPO_FEROMONIO_EPDOPTERUS,
        total: 1,
        lotes: [["L1"]],
        numerosOs: ["OS-050226/003"],
        produtos: ["Milho"],
        quantidades: ["5"],
        primeiraData: "2026-03-05T12:00:00.000Z",
        ultimaData: "2026-03-05T12:00:00.000Z",
        ids: ["c"],
        itens: [{ id: "c", numeroOs: "OS-050226/003" }],
      },
      {
        weekStart: "2026-03-09T03:00:00.000Z",
        empresa: "Outra",
        cliente: "",
        tipoControle: "Fumigação",
        total: 1,
        lotes: [["L9"]],
        numerosOs: ["OS-100326/001"],
        produtos: [],
        quantidades: [],
        primeiraData: "2026-03-10T12:00:00.000Z",
        ultimaData: "2026-03-10T12:00:00.000Z",
        ids: ["d"],
        itens: [{ id: "d", numeroOs: "OS-100326/001" }],
      },
    ]);

    assert.equal(semanas.length, 2);
    assert.equal(semanas[0].weekKey, "2026-W11");
    assert.equal(semanas[0].total, 1);
    assert.equal(semanas[0].empresas[0].clientes[0].cliente, "Sem cliente");

    const semana10 = semanas[1];
    assert.equal(semana10.weekKey, "2026-W10");
    assert.equal(semana10.inicio, "2026-03-02");
    assert.equal(semana10.fim, "2026-03-08");
    assert.equal(semana10.total, 3);
    assert.equal(semana10.empresas.length, 1);
    assert.equal(semana10.empresas[0].clientes[0].tipos.length, 1);
    assert.equal(semana10.empresas[0].clientes[0].tipos[0].tipoControle, TIPO_FEROMONIO_LEPIDOPTEROS);
    assert.equal(semana10.empresas[0].clientes[0].tipos[0].total, 3);
    assert.deepEqual(semana10.empresas[0].clientes[0].tipos[0].ids, ["a", "b", "c"]);
    assert.deepEqual(semana10.empresas[0].clientes[0].tipos[0].itens.map((item) => item.numeroOs), [
      "OS-030226/001",
      "OS-040226/002",
      "OS-050226/003",
    ]);
    assert.deepEqual(semana10.empresas[0].clientes[0].tipos[0].lotes, ["L1", "L2"]);
  });
});
