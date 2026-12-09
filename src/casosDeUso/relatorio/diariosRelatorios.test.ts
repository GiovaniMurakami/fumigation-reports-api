import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { montarDiasRelatorios } from "./diariosRelatorios";
import type { RelatorioDoc } from "../../infra/dynamodb/tipos";

const base = {
  usuarioId: "u1",
  empresa: "Acme",
  tipoControle: "Carregamento",
} as const;

describe("montarDiasRelatorios", () => {
  it("agrupa por dia e cliente com todos os ids", () => {
    const relatorios = [
      { ...base, id: "1", cliente: "Beta", dataTratamento: "2026-12-08T15:00:00.000Z", numeroOs: "OS-2" },
      { ...base, id: "2", cliente: "Alpha", dataTratamento: "2026-12-08T12:00:00.000Z", numeroOs: "OS-1" },
      { ...base, id: "3", cliente: "Alpha", dataTratamento: "2026-12-07T12:00:00.000Z", numeroOs: "OS-3" },
    ] as RelatorioDoc[];

    const dias = montarDiasRelatorios(relatorios);
    assert.equal(dias.length, 2);
    assert.equal(dias[0].total + dias[1].total, 3);
    const diaComDois = dias.find((dia) => dia.total === 2);
    assert.ok(diaComDois);
    assert.equal(diaComDois?.clientes.length, 2);
    assert.deepEqual(
      diaComDois?.clientes.flatMap((cliente) => cliente.itens.map((item) => item.id)).sort(),
      ["1", "2"],
    );
  });
});
