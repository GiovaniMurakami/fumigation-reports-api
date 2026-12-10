import {
  TIPO_FEROMONIO_EPDOPTERUS,
  TIPO_FEROMONIO_LEPIDOPTEROS,
} from "../../../src/dominio/regras/tiposControle";
import { destinatariosPorTipo, empresaPorNome } from "../../../src/dominio/regras/notificacao";

describe("destinatariosPorTipo", () => {
  it("retorna e-mails do tipo normalizado", () => {
    const mapa = {
      [TIPO_FEROMONIO_LEPIDOPTEROS]: ["a@ex.com", "b@ex.com", "A@ex.com"],
      Fumigação: ["fumo@ex.com"],
    };
    expect(destinatariosPorTipo(mapa, TIPO_FEROMONIO_EPDOPTERUS)).toEqual(["a@ex.com", "b@ex.com"]);
    expect(destinatariosPorTipo(mapa, "Fumigação")).toEqual(["fumo@ex.com"]);
  });

  it("retorna vazio sem mapeamento", () => {
    expect(destinatariosPorTipo(undefined, "Fumigação")).toEqual([]);
    expect(destinatariosPorTipo({}, "Fumigação")).toEqual([]);
  });
});

describe("empresaPorNome", () => {
  it("localiza empresa ignorando maiúsculas", () => {
    const empresas = [
      { id: "1", nome: "Bio Safe" },
      { id: "2", nome: "Galpex" },
    ];
    expect(empresaPorNome(empresas, " bio safe ")?.id).toBe("1");
    expect(empresaPorNome(empresas, "outra")).toBe(null);
  });
});
