import {
  idPacoteCompartilhamento,
  idPacoteSemanal,
  rotuloClienteRelatorio,
} from "../../../src/dominio/regras/compartilhamento";

describe("idPacoteCompartilhamento", () => {
  it("mantém pacote semanal por tipo", () => {
    expect(idPacoteCompartilhamento("2026-W49", { tipoControle: "Fumigação" })).toBe(
      idPacoteSemanal("2026-W49", "Fumigação"),
    );
  });

  it("gera id distinto para cliente e para tipo no mesmo dia", () => {
    const porTipo = idPacoteCompartilhamento("dia:2026-12-08", { tipoControle: "Fumigação" });
    const porCliente = idPacoteCompartilhamento("dia:2026-12-08", { cliente: "Acme" });
    expect(porTipo).toMatch(/^pacote:dia:2026-12-08:/);
    expect(porCliente).toMatch(/:cliente:acme$/);
    expect(porTipo).not.toBe(porCliente);
  });
});

describe("rotuloClienteRelatorio", () => {
  it("usa Sem cliente quando vazio", () => {
    expect(rotuloClienteRelatorio({})).toBe("Sem cliente");
    expect(rotuloClienteRelatorio({ cliente: "  Acme " })).toBe("Acme");
  });
});
