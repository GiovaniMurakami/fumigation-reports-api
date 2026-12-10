import {
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
} from "../../../src/dominio/regras/tiposControle";
import {
  agregarRelatoriosSemanais,
  fimSemanaFromInicio,
  montarSemanasRelatorios,
  weekKeyFromWeekStart,
  weekStartFromDate,
} from "../../../src/dominio/regras/semanaisRelatorios";
import { formatarDataSp } from "../../../src/dominio/regras/datas";

describe("formatarDataSp / week helpers", () => {
  it("formata data no fuso de São Paulo", () => {
    // 2026-03-02 03:00 UTC = 00:00 em SP (UTC-3)
    expect(formatarDataSp("2026-03-02T03:00:00.000Z")).toBe("2026-03-02");
    // 2026-03-02 02:00 UTC = 23:00 do dia anterior em SP
    expect(formatarDataSp("2026-03-02T02:00:00.000Z")).toBe("2026-03-01");
  });

  it("calcula weekKey e fim da semana a partir da segunda", () => {
    // Segunda 02/03/2026
    expect(weekKeyFromWeekStart("2026-03-02T03:00:00.000Z")).toBe("2026-W10");
    expect(fimSemanaFromInicio("2026-03-02T03:00:00.000Z")).toBe("2026-03-08");
  });

  it("trata datas ausentes ou inválidas", () => {
    expect(formatarDataSp(null)).toBe("");
    expect(formatarDataSp("invalida")).toBe("");
    expect(weekKeyFromWeekStart(null)).toBe("sem-data");
    expect(fimSemanaFromInicio(undefined)).toBe("");
    expect(weekStartFromDate(null)).toBe(null);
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

    expect(semanas.length).toBe(2);
    expect(semanas[0].weekKey).toBe("2026-W11");
    expect(semanas[0].total).toBe(1);
    expect(semanas[0].empresas[0].clientes[0].cliente).toBe("Sem cliente");

    const semana10 = semanas[1];
    expect(semana10.weekKey).toBe("2026-W10");
    expect(semana10.inicio).toBe("2026-03-02");
    expect(semana10.fim).toBe("2026-03-08");
    expect(semana10.total).toBe(3);
    expect(semana10.empresas.length).toBe(1);
    expect(semana10.empresas[0].clientes[0].tipos.length).toBe(1);
    expect(semana10.empresas[0].clientes[0].tipos[0].tipoControle).toBe(TIPO_FEROMONIO_LEPIDOPTEROS);
    expect(semana10.empresas[0].clientes[0].tipos[0].total).toBe(3);
    expect(semana10.empresas[0].clientes[0].tipos[0].ids).toEqual(["a", "b", "c"]);
    expect(semana10.empresas[0].clientes[0].tipos[0].itens.map((item) => item.numeroOs)).toEqual([
      "OS-030226/001",
      "OS-040226/002",
      "OS-050226/003",
    ]);
    expect(semana10.empresas[0].clientes[0].tipos[0].lotes).toEqual(["L1", "L2"]);
  });

  it("agregarRelatoriosSemanais agrupa relatórios em linhas por semana/empresa/cliente/tipo", () => {
    const linhas = agregarRelatoriosSemanais([
      { id: "1", empresa: "A", cliente: "C", tipoControle: "Fumigação", lotes: ["L1"], numeroOs: "OS-1", produto: "Soja", quantidade: "10", dataTratamento: "2026-03-03T12:00:00.000Z" },
      { id: "2", empresa: "A", cliente: "C", tipoControle: "Fumigação", lotes: ["L2"], numeroOs: "OS-2", dataTratamento: "2026-03-04T12:00:00.000Z" },
      { id: "3", empresa: "A", cliente: "C", tipoControle: "Fumigação", dataTratamento: "2026-03-10T12:00:00.000Z" },
    ]);
    expect(linhas.length).toBe(2);
    expect(formatarDataSp(linhas[0].weekStart)).toBe("2026-03-09");
    expect(linhas[1]).toMatchObject({
      total: 2,
      ids: ["1", "2"],
      produtos: ["Soja"],
      quantidades: ["10"],
      primeiraData: "2026-03-03T12:00:00.000Z",
      ultimaData: "2026-03-04T12:00:00.000Z",
    });
  });
});
