import { describe, expect, it } from "vitest";
import type { Relatorio } from "../../../src/dominio/entidade/relatorio";
import { relatorioBateFiltros } from "../../../src/dominio/regras/filtrosRelatorios";

const relatorio = (parcial: Partial<Relatorio>): Relatorio => ({
  id: "r1",
  ...parcial,
});

describe("relatorioBateFiltros", () => {
  it("filtra por dataOs no prefixo do número da O.S.", () => {
    const item = relatorio({ numeroOs: "OS-091226/001" });
    expect(relatorioBateFiltros(item, { dataOs: "091226" })).toBe(true);
    expect(relatorioBateFiltros(item, { dataOs: "081226" })).toBe(false);
  });

  it("filtra por período inclusivo na data de tratamento", () => {
    const item = relatorio({ dataTratamento: "2026-12-05T15:00:00.000Z" });
    expect(relatorioBateFiltros(item, { dataInicio: "2026-12-01", dataFim: "2026-12-09" })).toBe(true);
    expect(relatorioBateFiltros(item, { dataInicio: "2026-12-05", dataFim: "2026-12-05" })).toBe(true);
    expect(relatorioBateFiltros(item, { dataInicio: "2026-12-06" })).toBe(false);
    expect(relatorioBateFiltros(item, { dataFim: "2026-12-04" })).toBe(false);
  });

  it("rejeita relatório sem data de tratamento quando há período", () => {
    expect(relatorioBateFiltros(relatorio({}), { dataInicio: "2026-12-01" })).toBe(false);
  });
});
