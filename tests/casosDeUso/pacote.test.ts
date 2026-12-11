import { BuscarPacotePublico } from "../../src/casosDeUso/pacote/buscarPacotePublico";
import { CompartilharPacote } from "../../src/casosDeUso/pacote/compartilharPacote";
import { RevogarPacote } from "../../src/casosDeUso/pacote/revogarPacote";
import type { PacoteCompartilhamento } from "../../src/dominio/entidade/pacoteCompartilhamento";
import { escopoPacote } from "../../src/dominio/regras/compartilhamento";
import { derivarTokenCompartilhamento, tokenHash } from "../../src/helpers/token";
import {
  capturarErro,
  mockArmazenamentoGateway,
  mockPacoteGateway,
  mockRelatorioGateway,
  perfilFake,
  relatorioFake,
} from "../mocks/gateways";

const ID_TODAS = "pacote:2026-W10:fumigacao:escopo:todas";

const pacoteFake = (parcial: Partial<PacoteCompartilhamento> = {}): PacoteCompartilhamento => ({
  id: ID_TODAS,
  weekKey: "2026-W10",
  inicio: "2026-03-02",
  fim: "2026-03-08",
  tipoControle: "Fumigação",
  relatorioIds: ["r1"],
  tokenHash: tokenHash(derivarTokenCompartilhamento("pacote", ID_TODAS, 1)),
  versao: 1,
  ativo: true,
  escopo: "todas",
  ...parcial,
});

const dadosPacote = { weekKey: "2026-W10", inicio: "", fim: "", tipoControle: "Fumigação", cliente: "", relatorioIds: ["r1"] };

describe("CompartilharPacote", () => {
  it("ignora relatórios inválidos e reutiliza token ativo do pacote do mesmo escopo", async () => {
    const relatorios = mockRelatorioGateway();
    const pacotes = mockPacoteGateway();
    relatorios.buscarPorId.mockImplementation(async (id) => ({
      r1: relatorioFake({ id: "r1" }),
      r2: relatorioFake({ id: "r2", tipoControle: "Carregamento" }),
      r3: relatorioFake({ id: "r3", excluidoEm: "2026-01-01T00:00:00Z" }),
    } as Record<string, ReturnType<typeof relatorioFake>>)[id] ?? null);
    pacotes.buscarPorId.mockResolvedValue(pacoteFake({ createdAt: "2026-03-01T00:00:00Z", criadoPor: "u0" }));

    const saida = await CompartilharPacote.criar(relatorios, pacotes).executar({
      perfil: perfilFake(),
      dados: { ...dadosPacote, relatorioIds: ["r1", "r2", "r3", "r4"] },
    });

    expect(pacotes.buscarPorId).toHaveBeenCalledWith(ID_TODAS);
    expect(saida).toEqual({
      url: `https://app.teste/pacote/${derivarTokenCompartilhamento("pacote", ID_TODAS, 1)}`,
      weekKey: "2026-W10",
      inicio: "2026-03-02",
      fim: "2026-03-08",
      tipoControle: "Fumigação",
      cliente: "",
      total: 1,
    });
    const salvo = pacotes.salvar.mock.calls[0][0];
    expect(salvo).toMatchObject({ relatorioIds: ["r1"], criadoPor: "u0", atualizadoPor: "u1", createdAt: "2026-03-01T00:00:00Z", escopo: "todas", empresas: [] });
    expect(salvo).not.toHaveProperty("token");
    expect(relatorios.salvar).toHaveBeenCalledTimes(1);
  });

  it("perfis de empresas diferentes geram pacotes (ids e tokens) diferentes", async () => {
    const relatorios = mockRelatorioGateway();
    const pacotes = mockPacoteGateway();
    relatorios.buscarPorId.mockImplementation(async (id) => relatorioFake({ id, empresa: id === "rb" ? "Beta" : "Acme" }));
    const compartilhar = CompartilharPacote.criar(relatorios, pacotes);

    const acme = perfilFake({ id: "a", role: "funcionario", empresas: ["Acme"] });
    const beta = perfilFake({ id: "b", role: "funcionario", empresas: ["Beta"] });
    const urlAcme = (await compartilhar.executar({ perfil: acme, dados: { ...dadosPacote, relatorioIds: ["ra", "rb"] } })).url;
    const urlBeta = (await compartilhar.executar({ perfil: beta, dados: { ...dadosPacote, relatorioIds: ["ra", "rb"] } })).url;

    const [salvoAcme, salvoBeta] = pacotes.salvar.mock.calls.map(([pacote]) => pacote);
    expect(salvoAcme.id).toBe(`pacote:2026-W10:fumigacao:escopo:${escopoPacote(acme)}`);
    expect(salvoAcme).toMatchObject({ relatorioIds: ["ra"], empresas: ["Acme"], criadoPor: "a" });
    expect(salvoBeta).toMatchObject({ relatorioIds: ["rb"], empresas: ["Beta"], criadoPor: "b" });
    expect(salvoAcme.id).not.toBe(salvoBeta.id);
    expect(urlAcme).not.toBe(urlBeta);
  });

  it("nunca reutiliza pacote gravado com outro escopo", async () => {
    const relatorios = mockRelatorioGateway();
    const pacotes = mockPacoteGateway();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake());
    pacotes.buscarPorId.mockResolvedValue(pacoteFake({ escopo: "outro" }));
    const erro = await capturarErro(CompartilharPacote.criar(relatorios, pacotes).executar({ perfil: perfilFake(), dados: dadosPacote }));
    expect(erro.status).toBe(409);
    expect(pacotes.salvar).not.toHaveBeenCalled();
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
  const revogar = { weekKey: "2026-W10", tipoControle: "Fumigação", cliente: "" };

  it("revoga o pacote do escopo e incrementa a versão", async () => {
    const pacotes = mockPacoteGateway();
    pacotes.buscarPorId.mockImplementation(async (id) => (id === ID_TODAS ? pacoteFake() : null));
    await RevogarPacote.criar(pacotes, mockRelatorioGateway()).executar({ perfil: perfilFake(), dados: revogar });
    expect(pacotes.salvar.mock.calls[0][0]).toMatchObject({ id: ID_TODAS, ativo: false, tokenHash: null, versao: 2 });
  });

  it("pacote legado (sem escopo) só é revogado se todos os relatórios forem visíveis ao perfil", async () => {
    const pacotes = mockPacoteGateway();
    const relatorios = mockRelatorioGateway();
    const legado = pacoteFake({ id: "pacote:2026-W10:fumigacao", escopo: undefined, token: "tok", tokenHash: tokenHash("tok"), versao: undefined, relatorioIds: ["ra", "rb"] });
    pacotes.buscarPorId.mockImplementation(async (id) => (id === legado.id ? legado : null));
    relatorios.buscarPorId.mockImplementation(async (id) => relatorioFake({ id, empresa: id === "rb" ? "Beta" : "Acme" }));

    const acme = perfilFake({ role: "funcionario", empresas: ["Acme"] });
    const erro = await capturarErro(RevogarPacote.criar(pacotes, relatorios).executar({ perfil: acme, dados: revogar }));
    expect(erro.status).toBe(404);
    expect(pacotes.salvar).not.toHaveBeenCalled();

    const ambas = perfilFake({ role: "funcionario", empresas: ["Acme", "Beta"] });
    await RevogarPacote.criar(pacotes, relatorios).executar({ perfil: ambas, dados: revogar });
    const salvo = pacotes.salvar.mock.calls[0][0];
    expect(salvo).toMatchObject({ id: legado.id, ativo: false, tokenHash: null });
    expect(salvo).not.toHaveProperty("token");
  });

  it("não revoga pacote de outro escopo", async () => {
    const pacotes = mockPacoteGateway();
    pacotes.buscarPorId.mockResolvedValue(pacoteFake({ escopo: "outro" }));
    const erro = await capturarErro(RevogarPacote.criar(pacotes, mockRelatorioGateway()).executar({ perfil: perfilFake(), dados: revogar }));
    expect(erro.message).toBe("Pacote não encontrado.");
    expect(pacotes.salvar).not.toHaveBeenCalled();
  });

  it("pacote inexistente → 404", async () => {
    const erro = await capturarErro(RevogarPacote.criar(mockPacoteGateway(), mockRelatorioGateway()).executar({
      perfil: perfilFake(),
      dados: { weekKey: "w", tipoControle: "", cliente: "C" },
    }));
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
    const tokenDerivado = derivarTokenCompartilhamento("relatorio", "r1", 1);
    expect(relatorios.salvar.mock.calls[0][0].compartilhamento).toMatchObject({
      tokenHash: tokenHash(tokenDerivado),
      tokenHashLegado: tokenHash("rt"),
      versao: 1,
    });
    expect(relatorios.salvar.mock.calls[0][0].compartilhamento).not.toHaveProperty("token");

    expect(saida).toMatchObject({ titulo: "Cliente: Cliente A", tipoControle: "Cliente: Cliente A", cliente: "Cliente A", total: 1 });
    expect(saida.itens[0]).toMatchObject({
      tipoControle: "Arm. Feromônio - Lepidópteros",
      capa: "https://assinado/fumigacao/u1/capa.png",
      url: `https://app.teste/compartilhado/${tokenDerivado}`,
    });
  });
});
