import {
  adminRestrito,
  normalizarTiposControle,
  perfilUsuario,
  relatorioVisivelPara,
  resolverEmpresaRelatorio,
  usuarioAdministravelPor,
  usuarioAtivo,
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

describe("perfilUsuario (fail-closed)", () => {
  it("sem role/status vira leitor pendente", () => {
    const perfil = perfilUsuario({ id: "u", nome: "Legado", email: "l@x.com", senhaHash: "h", role: "", status: "" });
    expect(perfil).toMatchObject({ role: "leitor", status: "pendente" });
    expect(usuarioAtivo(perfil)).toBe(false);
  });
});

describe("usuarioAdministravelPor", () => {
  const admin = (empresas: string[]) => perfilUsuario({ id: "a", nome: "A", email: "a@x.com", senhaHash: "h", role: "admin", status: "ativo", empresas });
  const alvo = (empresas: string[], status: "ativo" | "pendente" = "ativo") =>
    ({ id: "b", nome: "B", email: "b@x.com", senhaHash: "h", role: "leitor", status, empresas });

  it("admin global administra qualquer usuário", () => {
    expect(adminRestrito(admin([]))).toBe(false);
    expect(usuarioAdministravelPor(admin([]), alvo(["Beta"]))).toBe(true);
  });

  it("admin restrito só alcança empresas contidas nas suas e pendentes sem empresa", () => {
    const restrito = admin(["Acme", "Gama"]);
    expect(adminRestrito(restrito)).toBe(true);
    expect(usuarioAdministravelPor(restrito, alvo(["Acme"]))).toBe(true);
    expect(usuarioAdministravelPor(restrito, alvo(["Acme", "Gama"]))).toBe(true);
    expect(usuarioAdministravelPor(restrito, alvo(["Acme", "Beta"]))).toBe(false);
    expect(usuarioAdministravelPor(restrito, alvo([], "pendente"))).toBe(true);
    expect(usuarioAdministravelPor(restrito, alvo([], "ativo"))).toBe(false);
  });
});
