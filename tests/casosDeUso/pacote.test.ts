import { BuscarPacotePublico } from "../../src/casosDeUso/pacote/buscarPacotePublico";
import { CompartilharPacote } from "../../src/casosDeUso/pacote/compartilharPacote";
import { RevogarPacote } from "../../src/casosDeUso/pacote/revogarPacote";
import type { PacoteCompartilhamento } from "../../src/dominio/entidade/pacoteCompartilhamento";
import { tokenHash } from "../../src/helpers/token";
import {
  capturarErro,
  mockArmazenamentoGateway,
  mockPacoteGateway,
  mockRelatorioGateway,
  perfilFake,
  relatorioFake,
} from "../mocks/gateways";

const pacoteFake = (parcial: Partial<PacoteCompartilhamento> = {}): PacoteCompartilhamento => ({
  id: "pacote:2026-W10:fumigacao",
  weekKey: "2026-W10",
  inicio: "2026-03-02",
  fim: "2026-03-08",
  tipoControle: "Fumigação",
  relatorioIds: ["r1"],
  token: "tok",
  tokenHash: tokenHash("tok"),
  ativo: true,
  ...parcial,
});

describe("CompartilharPacote", () => {
  it("ignora relatórios inválidos e reutiliza token ativo do pacote", async () => {
    const relatorios = mockRelatorioGateway();
    const pacotes = mockPacoteGateway();
    relatorios.buscarPorId.mockImplementation(async (id) => ({
      r1: relatorioFake({ id: "r1" }),
      r2: relatorioFake({ id: "r2", tipoControle: "Carregamento" }),
      r3: relatorioFake({ id: "r3", excluidoEm: "2026-01-01T00:00:00Z" }),
    } as Record<string, ReturnType<typeof relatorioFake>>)[id] ?? null);
    pacotes.buscarPorId.mockResolvedValue(pacoteFake({ createdAt: "2026-03-01T00:00:00Z" }));

    const saida = await CompartilharPacote.criar(relatorios, pacotes).executar({
      perfil: perfilFake(),
      dados: { weekKey: "2026-W10", inicio: "", fim: "", tipoControle: "Fumigação", cliente: "", relatorioIds: ["r1", "r2", "r3", "r4"] },
    });

    expect(saida).toEqual({
      url: "https://app.teste/pacote/tok",
      weekKey: "2026-W10",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Fumigação",
      cliente: "",
      total: 1,
    });
    expect(pacotes.salvar.mock.calls[0][0]).toMatchObject({ relatorioIds: ["r1"], criadoPor: "u1", createdAt: "2026-03-01T00:00:00Z" });
    expect(relatorios.salvar).toHaveBeenCalledTimes(1);
  });

  it("sem relatórios válidos → 404", async () => {
    const erro = await capturarErro(CompartilharPacote.criar(mockRelatorioGateway(), mockPacoteGateway()).executar({
      perfil: perfilFake(),
      dados: { weekKey: "w", inicio: "", fim: "", tipoControle: "", cliente: "Cliente A", relatorioIds: ["x"] },
    }));
    expect(erro.status).toBe(404);
    expect(erro.message).toBe("Nenhum relatório válido para montar o pacote.");
  });
});

describe("RevogarPacote", () => {
  it("cai no id semanal legado quando só o tipo é informado", async () => {
    const pacotes = mockPacoteGateway();
    pacotes.buscarPorId.mockResolvedValueOnce(null).mockResolvedValueOnce(pacoteFake());
    await RevogarPacote.criar(pacotes).executar({ weekKey: "2026-W10", tipoControle: "Fumigação", cliente: "" });
    expect(pacotes.buscarPorId).toHaveBeenNthCalledWith(2, "pacote:2026-W10:fumigacao");
    expect(pacotes.salvar.mock.calls[0][0].ativo).toBe(false);
  });

  it("pacote inexistente → 404", async () => {
    const erro = await capturarErro(RevogarPacote.criar(mockPacoteGateway()).executar({ weekKey: "w", tipoControle: "", cliente: "C" }));
    expect(erro.message).toBe("Pacote não encontrado.");
  });
});

describe("BuscarPacotePublico", () => {
  it("pacote revogado → 404", async () => {
    const pacotes = mockPacoteGateway();
    pacotes.buscarPorTokenHash.mockResolvedValue(pacoteFake({ ativo: false }));
    const erro = await capturarErro(BuscarPacotePublico.criar(pacotes, mockRelatorioGateway(), mockArmazenamentoGateway()).executar({ token: "tok" }));
    expect(erro.message).toBe("Este pacote não existe ou foi revogado.");
  });

  it("monta itens com capa assinada e título por cliente", async () => {
    const pacotes = mockPacoteGateway();
    const relatorios = mockRelatorioGateway();
    pacotes.buscarPorTokenHash.mockResolvedValue(pacoteFake({ tipoControle: "", cliente: "Cliente A", relatorioIds: ["r1", "sumiu"] }));
    relatorios.buscarPorId.mockImplementation(async (id) => (id === "r1"
      ? relatorioFake({
        tipoControle: "Arm. Feromônio - Epdópterus",
        fotos: [{ url: "u", chave: "fumigacao/u1/capa.png", nome: "c", contentType: "image/png" }],
        compartilhamento: { token: "rt", tokenHash: tokenHash("rt"), ativo: true },
      })
      : null));

    const saida = await BuscarPacotePublico.criar(pacotes, relatorios, mockArmazenamentoGateway(true)).executar({ token: "tok" });

    expect(saida).toMatchObject({ titulo: "Cliente: Cliente A", tipoControle: "Cliente: Cliente A", cliente: "Cliente A", total: 1 });
    expect(saida.itens[0]).toMatchObject({
      tipoControle: "Arm. Feromônio - Lepidópteros",
      capa: "https://assinado/fumigacao/u1/capa.png",
      url: "https://app.teste/compartilhado/rt",
    });
  });
});
