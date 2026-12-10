import {
  TIPO_FEROMONIO_COLEOPTEROS,
  TIPO_FEROMONIO_COLEOPTERUS,
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
  normalizarTipoControle,
} from "../../../src/dominio/regras/tiposControle";
import { mesclarPastasAgregadas } from "../../../src/dominio/regras/pastasRelatorios";

describe("normalizarTipoControle", () => {
  it("mapeia Epdópterus para Lepidópteros", () => {
    expect(normalizarTipoControle(TIPO_FEROMONIO_EPDOPTERUS)).toBe(TIPO_FEROMONIO_LEPIDOPTEROS);
  });

  it("mapeia Coleopterus para Coleópteros", () => {
    expect(normalizarTipoControle(TIPO_FEROMONIO_COLEOPTERUS)).toBe(TIPO_FEROMONIO_COLEOPTEROS);
  });

  it("preserva demais tipos e vazio", () => {
    expect(normalizarTipoControle("Fumigação")).toBe("Fumigação");
    expect(normalizarTipoControle("")).toBe("Relatório de controle");
    expect(normalizarTipoControle(null)).toBe("Relatório de controle");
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

    expect(pastas.length).toBe(2);
    expect(pastas[0]).toEqual({
      tipoControle: TIPO_FEROMONIO_LEPIDOPTEROS,
      total: 52,
      latestDate: "2026-03-01T12:00:00.000Z",
      coverChave: "capa-epdo",
      coverUrl: "https://exemplo/epdo",
    });
    expect(pastas[1].tipoControle).toBe("Fumigação");
    expect(pastas[1].total).toBe(5);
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

    expect(pastas.length).toBe(1);
    expect(pastas[0].total).toBe(3);
    expect(pastas[0].coverChave).toBe("nova");
    expect(pastas[0].coverUrl).toBe("https://exemplo/nova");
  });
});
