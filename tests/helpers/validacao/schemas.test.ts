import { atualizarRelatorioSchema, DADOS_RELATORIO_MAX_BYTES, DADOS_RELATORIO_MAX_PROFUNDIDADE, relatorioSchema, validarUsuarioSchema } from "../../../src/helpers/validacao/schemas";

describe("validarUsuarioSchema", () => {
  it("aceita tiposControle e lista vazia", () => {
    const comTipos = validarUsuarioSchema.safeParse({
      role: "leitor",
      empresas: ["Mogiana"],
      tiposControle: ["Fumigação", "Serviços Gerais"],
    });
    expect(comTipos.success).toBe(true);
    if (comTipos.success) {
      expect(comTipos.data.tiposControle).toEqual(["Fumigação", "Serviços Gerais"]);
    }

    const vazio = validarUsuarioSchema.safeParse({
      role: "admin",
      tiposControle: [],
    });
    expect(vazio.success).toBe(true);
    if (vazio.success) {
      expect(vazio.data.tiposControle).toEqual([]);
    }
  });
});

describe("relatorioSchema (limites de entrada)", () => {
  const foto = { url: "https://bucket/fumigacao/a.png", chave: "fumigacao/a.png", nome: "a.png", contentType: "image/png" };

  it("fotos só com URL https", () => {
    expect(relatorioSchema.safeParse({ tipoControle: "Fumigação", fotos: [foto] }).success).toBe(true);
    for (const url of ["http://bucket/a.png", "javascript:alert(1)", "data:image/png;base64,AA"]) {
      expect(relatorioSchema.safeParse({ tipoControle: "Fumigação", fotos: [{ ...foto, url }] }).success).toBe(false);
    }
  });

  it("dados limitados em tamanho e profundidade", () => {
    const aninhado = (niveis: number): Record<string, unknown> => (niveis <= 1 ? { v: 1 } : { n: aninhado(niveis - 1) });
    expect(relatorioSchema.safeParse({ tipoControle: "x", dados: aninhado(DADOS_RELATORIO_MAX_PROFUNDIDADE) }).success).toBe(true);
    expect(relatorioSchema.safeParse({ tipoControle: "x", dados: aninhado(DADOS_RELATORIO_MAX_PROFUNDIDADE + 1) }).success).toBe(false);
    expect(relatorioSchema.safeParse({ tipoControle: "x", dados: { texto: "a".repeat(DADOS_RELATORIO_MAX_BYTES) } }).success).toBe(false);
    expect(atualizarRelatorioSchema.safeParse({ dados: { texto: "a".repeat(DADOS_RELATORIO_MAX_BYTES) } }).success).toBe(false);
  });
});
