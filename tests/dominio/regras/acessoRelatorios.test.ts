import {
  normalizarTiposControle,
  relatorioVisivelPara,
  resolverEmpresaRelatorio,
  usuarioPodeVerTipo,
} from "../../../src/dominio/regras/acessoRelatorios";

describe("relatorioVisivelPara (regra de acesso)", () => {
  it("admin sem empresas e sem tipos vê tudo", () => {
    const perfil = { role: "admin", empresas: [], tiposControle: [] };
    expect(relatorioVisivelPara(perfil, { empresa: "Qualquer", tipoControle: "Carregamento" })).toBe(true);
    expect(relatorioVisivelPara(perfil, {})).toBe(true);
  });

  it("tiposControle vazio não filtra tipo", () => {
    const perfil = { role: "leitor", empresas: ["Mogiana"], tiposControle: [] };
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Qualquer tipo" })).toBe(true);
    expect(relatorioVisivelPara(perfil, { empresa: "Outra", tipoControle: "Qualquer tipo" })).toBe(false);
  });

  it("tiposControle preenchido restringe tipos", () => {
    const perfil = { role: "funcionario", empresas: ["Mogiana"], tiposControle: ["Fumigação", "Serviços Gerais"] };
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Fumigação" })).toBe(true);
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Serviços Gerais" })).toBe(true);
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Carregamento" })).toBe(false);
  });

  it("leitor sem empresa fica bloqueado", () => {
    const perfil = { role: "leitor", empresas: [], tiposControle: ["Fumigação"] };
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Fumigação" })).toBe(false);
    expect(relatorioVisivelPara(perfil, { empresa: "", tipoControle: "Fumigação" })).toBe(false);
  });

  it("admin global vê qualquer empresa", () => {
    expect(
      relatorioVisivelPara(
        { role: "admin", empresas: [], tiposControle: [] },
        { empresa: "Mogiana", tipoControle: "Fumigação" },
      ),
    ).toBe(true);
  });

  it("leitor só vê empresa e tipos liberados", () => {
    const perfil = { role: "leitor", empresas: ["Mogiana"], tiposControle: ["Fumigação"] };
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Fumigação" })).toBe(true);
    expect(relatorioVisivelPara(perfil, { empresa: "Outra", tipoControle: "Fumigação" })).toBe(false);
    expect(relatorioVisivelPara(perfil, { empresa: "Mogiana", tipoControle: "Carregamento" })).toBe(false);
  });
});

describe("usuarioPodeVerTipo", () => {
  it("lista vazia permite todos", () => {
    expect(usuarioPodeVerTipo([], "Fumigação")).toBe(true);
    expect(usuarioPodeVerTipo(null, "Carregamento")).toBe(true);
  });

  it("lista preenchida só libera marcados", () => {
    expect(usuarioPodeVerTipo(["Fumigação"], "Fumigação")).toBe(true);
    expect(usuarioPodeVerTipo(["Fumigação"], "Carregamento")).toBe(false);
  });
});

describe("normalizarTiposControle", () => {
  it("remove vazios e duplicatas", () => {
    expect(
      normalizarTiposControle({ tiposControle: [" Fumigação ", "Fumigação", "", "Carregamento"] }),
    ).toEqual(["Fumigação", "Carregamento"]);
  });
});

describe("resolverEmpresaRelatorio", () => {
  it("admin global aceita qualquer empresa informada", () => {
    expect(resolverEmpresaRelatorio({ role: "admin", empresas: [] }, " Nova ")).toBe("Nova");
  });

  it("usuário com uma única empresa sempre grava nela", () => {
    expect(resolverEmpresaRelatorio({ role: "funcionario", empresas: ["A"] }, "Z")).toBe("A");
  });

  it("usuário com várias empresas precisa informar uma delas", () => {
    expect(resolverEmpresaRelatorio({ role: "funcionario", empresas: ["A", "B"] })).toBe("");
    expect(resolverEmpresaRelatorio({ role: "funcionario", empresas: ["A", "B"] }, "B")).toBe("B");
  });

  it("leitor sem vínculo não grava empresa", () => {
    expect(resolverEmpresaRelatorio({ role: "leitor", empresas: [] }, "Z")).toBe("");
  });
});
