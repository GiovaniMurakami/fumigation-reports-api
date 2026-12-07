import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filtroAcessoRelatorios,
  normalizarTiposControle,
  relatorioVisivelPara,
  usuarioPodeVerTipo,
} from "./filtroAcessoRelatorios";

describe("filtroAcessoRelatorios", () => {
  it("admin sem empresas e sem tipos vê tudo", () => {
    assert.deepEqual(
      filtroAcessoRelatorios({ role: "admin", empresas: [], tiposControle: [] }),
      {},
    );
  });

  it("tiposControle vazio não filtra tipo", () => {
    const filtro = filtroAcessoRelatorios({
      role: "leitor",
      empresas: ["Mogiana"],
      tiposControle: [],
    });
    assert.deepEqual(filtro.empresa, { $in: ["Mogiana"] });
    assert.equal("tipoControle" in filtro, false);
  });

  it("tiposControle preenchido restringe tipos", () => {
    const filtro = filtroAcessoRelatorios({
      role: "funcionario",
      empresas: ["Mogiana"],
      tiposControle: ["Fumigação", "Serviços Gerais"],
    });
    assert.deepEqual(filtro, {
      empresa: { $in: ["Mogiana"] },
      tipoControle: { $in: ["Fumigação", "Serviços Gerais"] },
    });
  });

  it("leitor sem empresa fica bloqueado", () => {
    assert.deepEqual(
      filtroAcessoRelatorios({ role: "leitor", empresas: [], tiposControle: ["Fumigação"] }),
      {
        empresa: "__sem_empresa_vinculada__",
        tipoControle: { $in: ["Fumigação"] },
      },
    );
  });
});

describe("usuarioPodeVerTipo", () => {
  it("lista vazia permite todos", () => {
    assert.equal(usuarioPodeVerTipo([], "Fumigação"), true);
    assert.equal(usuarioPodeVerTipo(null, "Carregamento"), true);
  });

  it("lista preenchida só libera marcados", () => {
    assert.equal(usuarioPodeVerTipo(["Fumigação"], "Fumigação"), true);
    assert.equal(usuarioPodeVerTipo(["Fumigação"], "Carregamento"), false);
  });
});

describe("normalizarTiposControle", () => {
  it("remove vazios e duplicatas", () => {
    assert.deepEqual(
      normalizarTiposControle({ tiposControle: [" Fumigação ", "Fumigação", "", "Carregamento"] }),
      ["Fumigação", "Carregamento"],
    );
  });
});

describe("relatorioVisivelPara", () => {
  it("admin global vê qualquer empresa", () => {
    assert.equal(
      relatorioVisivelPara(
        { role: "admin", empresas: [], tiposControle: [] },
        { empresa: "Mogiana", tipoControle: "Fumigação" },
      ),
      true,
    );
  });

  it("leitor só vê empresa e tipos liberados", () => {
    const perfil = { role: "leitor", empresas: ["Mogiana"], tiposControle: ["Fumigação"] };
    assert.equal(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Fumigação" }), true);
    assert.equal(relatorioVisivelPara(perfil, { empresa: "Outra", tipoControle: "Fumigação" }), false);
    assert.equal(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Carregamento" }), false);
  });
});
