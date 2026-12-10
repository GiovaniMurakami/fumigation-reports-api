import { montarDiasRelatorios } from "../../../src/dominio/regras/diariosRelatorios";
import type { Relatorio } from "../../../src/dominio/entidade/relatorio";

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
    ] as Relatorio[];

    const dias = montarDiasRelatorios(relatorios);
    expect(dias.length).toBe(2);
    expect(dias[0].total + dias[1].total).toBe(3);
    const diaComDois = dias.find((dia) => dia.total === 2);
    expect(diaComDois).toBeTruthy();
    expect(diaComDois?.clientes.length).toBe(2);
    expect(
      diaComDois?.clientes.flatMap((cliente) => cliente.itens.map((item) => item.id)).sort(),
    ).toEqual(["1", "2"]);
  });

  it("ordena dias do mais recente e agrupa datas inválidas em sem-data", () => {
    const relatorios = [
      { ...base, id: "a", cliente: "", dataTratamento: "invalida" },
      { ...base, id: "b", cliente: "Acme", dataTratamento: "2026-12-09T12:00:00.000Z" },
      { ...base, id: "b", cliente: "Acme", dataTratamento: "2026-12-09T13:00:00.000Z" },
    ] as Relatorio[];

    const dias = montarDiasRelatorios(relatorios);
    expect(dias.map((dia) => dia.dayKey)).toEqual(["2026-12-09", "sem-data"]);
    expect(dias[0]).toMatchObject({ weekKey: "dia:2026-12-09", inicio: "2026-12-09", fim: "2026-12-09", total: 1, label: "09/12/2026" });
    expect(dias[1]).toMatchObject({ label: "Sem data", inicio: "", fim: "" });
    expect(dias[1].clientes[0].cliente).toBe("Sem cliente");
  });
});
