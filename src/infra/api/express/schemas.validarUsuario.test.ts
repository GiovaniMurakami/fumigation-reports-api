import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validarUsuarioSchema } from "./schemas";

describe("validarUsuarioSchema", () => {
  it("aceita tiposControle e lista vazia", () => {
    const comTipos = validarUsuarioSchema.safeParse({
      role: "leitor",
      empresas: ["Mogiana"],
      tiposControle: ["Fumigação", "Serviços Gerais"],
    });
    assert.equal(comTipos.success, true);
    if (comTipos.success) {
      assert.deepEqual(comTipos.data.tiposControle, ["Fumigação", "Serviços Gerais"]);
    }

    const vazio = validarUsuarioSchema.safeParse({
      role: "admin",
      tiposControle: [],
    });
    assert.equal(vazio.success, true);
    if (vazio.success) {
      assert.deepEqual(vazio.data.tiposControle, []);
    }
  });
});
