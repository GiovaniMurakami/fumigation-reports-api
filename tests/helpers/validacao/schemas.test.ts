import { validarUsuarioSchema } from "../../../src/helpers/validacao/schemas";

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
