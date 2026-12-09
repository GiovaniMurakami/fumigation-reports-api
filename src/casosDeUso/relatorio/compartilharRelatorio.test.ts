import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  idPacoteCompartilhamento,
  idPacoteSemanal,
  rotuloClienteRelatorio,
} from "./compartilharRelatorio";

describe("idPacoteCompartilhamento", () => {
  it("mantém pacote semanal por tipo", () => {
    assert.equal(
      idPacoteCompartilhamento("2026-W49", { tipoControle: "Fumigação" }),
      idPacoteSemanal("2026-W49", "Fumigação"),
    );
  });

  it("gera id distinto para cliente e para tipo no mesmo dia", () => {
    const porTipo = idPacoteCompartilhamento("dia:2026-12-08", { tipoControle: "Fumigação" });
    const porCliente = idPacoteCompartilhamento("dia:2026-12-08", { cliente: "Acme" });
    assert.match(porTipo, /^pacote:dia:2026-12-08:/);
    assert.match(porCliente, /:cliente:acme$/);
    assert.notEqual(porTipo, porCliente);
  });
});

describe("rotuloClienteRelatorio", () => {
  it("usa Sem cliente quando vazio", () => {
    assert.equal(rotuloClienteRelatorio({}), "Sem cliente");
    assert.equal(rotuloClienteRelatorio({ cliente: "  Acme " }), "Acme");
  });
});
