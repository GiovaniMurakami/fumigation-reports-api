import { AtualizarRelatorio } from "../../src/casosDeUso/relatorio/atualizarRelatorio";
import { BuscarRelatorioPublico } from "../../src/casosDeUso/relatorio/buscarRelatorioPublico";
import { CadastrarRelatorio } from "../../src/casosDeUso/relatorio/cadastrarRelatorio";
import { CarregarRelatoriosFiltrados } from "../../src/casosDeUso/relatorio/carregarRelatoriosFiltrados";
import { CompartilharRelatorio } from "../../src/casosDeUso/relatorio/compartilharRelatorio";
import { ExcluirRelatorio } from "../../src/casosDeUso/relatorio/excluirRelatorio";
import { GerarNumeroOs } from "../../src/casosDeUso/relatorio/gerarNumeroOs";
import { ListarRelatorios } from "../../src/casosDeUso/relatorio/listarRelatorios";
import { NotificarCriacaoRelatorio } from "../../src/casosDeUso/relatorio/notificarCriacaoRelatorio";
import { PurgarRelatoriosExpirados } from "../../src/casosDeUso/relatorio/purgarRelatoriosExpirados";
import { RevogarCompartilhamentoRelatorio } from "../../src/casosDeUso/relatorio/revogarCompartilhamentoRelatorio";
import { SerializadorRelatorio } from "../../src/casosDeUso/relatorio/serializarRelatorio";
import { ErroIntegracaoEstoque } from "../../src/dominio/gateway/estoqueGateway";
import type { DadosRelatorio } from "../../src/helpers/validacao/schemas";
import { derivarTokenCompartilhamento, tokenHash } from "../../src/helpers/token";
import {
  capturarErro,
  mockArmazenamentoGateway,
  mockCadastroGateway,
  mockEmailGateway,
  mockEmpresaGateway,
  mockEstoqueGateway,
  mockOsGateway,
  mockRelatorioGateway,
  perfilFake,
  relatorioFake,
} from "../mocks/gateways";

function montarCadastro() {
  const relatorios = mockRelatorioGateway();
  const cadastros = mockCadastroGateway();
  const estoque = mockEstoqueGateway();
  const os = mockOsGateway(7);
  const empresas = mockEmpresaGateway();
  const email = mockEmailGateway();
  const caso = CadastrarRelatorio.criar({
    relatorioGateway: relatorios,
    cadastroGateway: cadastros,
    estoqueGateway: estoque,
    gerarNumeroOs: GerarNumeroOs.criar(os),
    notificarCriacao: NotificarCriacaoRelatorio.criar(empresas, relatorios, email),
    serializador: SerializadorRelatorio.criar(mockArmazenamentoGateway()),
  });
  return { caso, relatorios, cadastros, estoque, os, empresas, email };
}

const assinatura = (id: string) => ({ id, nome: `Eng ${id}`, url: `https://x/${id}.png`, chave: `fumigacao/${id}.png`, contentType: "image/png" });

const dadosRelatorio = (parcial: Partial<DadosRelatorio> = {}): DadosRelatorio => ({
  cliente: "Cliente A",
  dataTratamento: "2026-03-01T12:00:00.000Z",
  fotos: [],
  ...parcial,
} as DadosRelatorio);

describe("CadastrarRelatorio", () => {
  it("gera OS sequencial, consolida lotes e resolve assinaturas do cadastro global", async () => {
    const { caso, relatorios, cadastros, os } = montarCadastro();
    cadastros.buscarCadastroGlobal.mockResolvedValue({ id: "global", assinaturas: [assinatura("a1"), assinatura("a2")] });

    const saida = await caso.executar({
      perfil: perfilFake({ empresas: ["Acme"] }),
      dados: dadosRelatorio({ lotes: [" l1 "], lotesQuantidades: [{ lote: "l2 ", quantidade: " 10 " }], assinaturaIds: ["a1"] }),
    });

    expect(os.incrementarContador).toHaveBeenCalledWith(expect.objectContaining({ dataKey: "ACME:010326", dataOs: "010326" }));
    expect(saida.numeroOs).toBe("OS-010326/007");
    expect(saida.lotes).toEqual(["L1", "L2", "OS-010326/007"]);
    expect(saida.lotesQuantidades).toEqual([{ lote: "L2", quantidade: "10" }]);
    expect(saida.assinaturas).toEqual([assinatura("a1")]);
    expect(saida).not.toHaveProperty("usuarioId");
    expect(relatorios.salvar.mock.calls[0][0]).not.toHaveProperty("assinaturaIds");
  });

  it("recusa fotos fora do prefixo do usuário", async () => {
    const { caso, relatorios } = montarCadastro();
    const erro = await capturarErro(caso.executar({
      perfil: perfilFake(),
      dados: dadosRelatorio({ fotos: [{ url: "u", chave: "fumigacao/outro/x.png", nome: "x", contentType: "image/png" }] }),
    }));
    expect(erro.status).toBe(400);
    expect(relatorios.salvar).not.toHaveBeenCalled();
  });

  it("desfaz a gravação quando a baixa de estoque do carregamento falha", async () => {
    const { caso, relatorios, estoque } = montarCadastro();
    estoque.baixarCarregamento.mockRejectedValue(new ErroIntegracaoEstoque("Estoque respondeu 409: saldo do lote L9 = 3", 409));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const erro = await capturarErro(caso.executar({
      perfil: perfilFake({ empresas: ["Acme"] }),
      dados: dadosRelatorio({ tipoControle: "Carregamento", produto: "Milho" }),
    }));

    expect(erro.status).toBe(409);
    expect(erro.message).toBe("Não foi possível dar baixa no estoque. Saldo insuficiente ou lote indisponível no estoque.");
    expect(relatorios.excluir).toHaveBeenCalledWith(relatorios.salvar.mock.calls[0][0].id);
  });

  it("falha de e-mail não impede a criação", async () => {
    const { caso, empresas, email } = montarCadastro();
    empresas.listar.mockResolvedValue([{ id: "e", nome: "Acme", notificacoesEmail: { "Fumigação": ["a@x.com"] } }]);
    email.enviar.mockRejectedValue(new Error("SES"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const saida = await caso.executar({ perfil: perfilFake({ empresas: ["Acme"] }), dados: dadosRelatorio({ tipoControle: "Fumigação" }) });
    expect(saida.id).toEqual(expect.any(String));
    expect(email.enviar).toHaveBeenCalled();
  });
});

describe("AtualizarRelatorio", () => {
  const montar = () => {
    const relatorios = mockRelatorioGateway();
    const estoque = mockEstoqueGateway();
    const caso = AtualizarRelatorio.criar({
      relatorioGateway: relatorios,
      estoqueGateway: estoque,
      serializador: SerializadorRelatorio.criar(mockArmazenamentoGateway()),
    });
    return { caso, relatorios, estoque };
  };

  it("relatório inexistente → 404 antes de validar o corpo", async () => {
    const { caso } = montar();
    const erro = await capturarErro(caso.executar({ perfil: perfilFake(), id: "x", dados: { dataTratamento: "não é data" } }));
    expect(erro.status).toBe(404);
  });

  it("corpo inválido → 400 com erros detalhados", async () => {
    const { caso, relatorios } = montar();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake());
    const erro = await capturarErro(caso.executar({ perfil: perfilFake(), id: "r1", dados: { lotesQuantidades: "x" } }));
    expect(erro.status).toBe(400);
    expect(erro.corpoResposta()).toMatchObject({ mensagem: "Revise os dados do relatório.", erros: { lotesQuantidades: expect.any(Array) } });
  });

  it("nova lista de quantidades substitui os lotes avulsos", async () => {
    const { caso, relatorios } = montar();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ lotes: ["ANTIGO", "OS-010326/001"] }));
    const saida = await caso.executar({ perfil: perfilFake(), id: "r1", dados: { lotesQuantidades: [{ lote: "novo", quantidade: "5" }] } });
    expect(saida.lotes).toEqual(["NOVO", "OS-010326/001"]);
  });

  it("valida período combinando valores novos e existentes", async () => {
    const { caso, relatorios } = montar();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ dataInicio: "2026-03-10T00:00:00.000Z" }));
    const erro = await capturarErro(caso.executar({ perfil: perfilFake(), id: "r1", dados: { dataFim: "2026-03-01T00:00:00.000Z" } }));
    expect(erro.message).toBe("A data de fim não pode ser anterior à data de início.");
  });

  it("falha na baixa devolve o relatório salvo junto com o erro", async () => {
    const { caso, relatorios, estoque } = montar();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ tipoControle: "Carregamento" }));
    estoque.baixarCarregamento.mockRejectedValue(new Error(""));

    const erro = await capturarErro(caso.executar({ perfil: perfilFake(), id: "r1", dados: { produto: "Soja" } }));
    expect(erro.status).toBe(502);
    expect(erro.corpoResposta()).toMatchObject({
      mensagem: "Relatório salvo, mas a baixa de estoque falhou.",
      relatorio: { id: "r1", produto: "Soja" },
    });
    expect(relatorios.salvar).toHaveBeenCalled();
  });
});

describe("ExcluirRelatorio / PurgarRelatoriosExpirados", () => {
  it("estorna carregamento e marca standby de 7 dias", async () => {
    const relatorios = mockRelatorioGateway();
    const estoque = mockEstoqueGateway();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ tipoControle: "Carregamento", compartilhamento: { token: "t", ativo: true } }));

    const saida = await ExcluirRelatorio.criar(relatorios, estoque).executar({ perfil: perfilFake(), id: "r1" });

    expect(estoque.estornarCarregamento).toHaveBeenCalledWith(expect.objectContaining({ relatorioId: "r1" }));
    expect(saida.mensagem).toBe("Relatório movido para exclusão. Será removido definitivamente em 7 dias.");
    expect(relatorios.salvar.mock.calls[0][0].compartilhamento?.ativo).toBe(false);
  });

  it("estorno falhando impede a exclusão", async () => {
    const relatorios = mockRelatorioGateway();
    const estoque = mockEstoqueGateway();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ tipoControle: "Carregamento" }));
    estoque.estornarCarregamento.mockRejectedValue({});

    const erro = await capturarErro(ExcluirRelatorio.criar(relatorios, estoque).executar({ perfil: perfilFake(), id: "r1" }));
    expect(erro.status).toBe(502);
    expect(erro.message).toBe("Não foi possível estornar o estoque deste carregamento.");
    expect(relatorios.salvar).not.toHaveBeenCalled();
  });

  it("purge remove só os vencidos", async () => {
    const relatorios = mockRelatorioGateway();
    relatorios.listar.mockResolvedValue([
      relatorioFake({ id: "vencido", excluidoEm: "2026-01-01T00:00:00Z", excluirApos: "2026-01-08T00:00:00Z" }),
      relatorioFake({ id: "futuro", excluidoEm: "2026-01-05T00:00:00Z", excluirApos: "2026-01-12T00:00:00Z" }),
      relatorioFake({ id: "ativo" }),
    ]);
    const saida = await PurgarRelatoriosExpirados.criar(relatorios).executar({ agora: new Date("2026-01-10T00:00:00Z") });
    expect(saida).toEqual({ analisados: 3, removidos: 1, ids: ["vencido"] });
    expect(relatorios.excluir).toHaveBeenCalledTimes(1);
  });
});

describe("compartilhamento de relatório", () => {
  it("reutiliza token derivado ativo sem gravar", async () => {
    const relatorios = mockRelatorioGateway();
    const token = derivarTokenCompartilhamento("relatorio", "r1", 3);
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ compartilhamento: { tokenHash: tokenHash(token), versao: 3, ativo: true } }));
    const saida = await CompartilharRelatorio.criar(relatorios).executar({ perfil: perfilFake(), id: "r1" });
    expect(saida).toEqual({ url: `https://app.teste/compartilhado/${token}`, reutilizado: true });
    expect(relatorios.salvar).not.toHaveBeenCalled();
  });

  it("link legado (token em claro) migra para o derivado e o hash antigo continua aceito", async () => {
    const relatorios = mockRelatorioGateway();
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ compartilhamento: { token: "tok", tokenHash: tokenHash("tok"), ativo: true, criadoEm: "2026-01-01" } }));
    const saida = await CompartilharRelatorio.criar(relatorios).executar({ perfil: perfilFake(), id: "r1" });

    const token = derivarTokenCompartilhamento("relatorio", "r1", 1);
    expect(saida).toEqual({ url: `https://app.teste/compartilhado/${token}`, reutilizado: true });
    const salvo = relatorios.salvar.mock.calls[0][0].compartilhamento;
    expect(salvo).toEqual({ ativo: true, tokenHash: tokenHash(token), tokenHashLegado: tokenHash("tok"), versao: 1, criadoEm: "2026-01-01" });
  });

  it("revogar aceita relatório já excluído, mas respeita visibilidade", async () => {
    const relatorios = mockRelatorioGateway();
    const caso = RevogarCompartilhamentoRelatorio.criar(relatorios);
    relatorios.buscarPorId.mockResolvedValue(relatorioFake({ excluidoEm: "2026-01-01T00:00:00Z", compartilhamento: { token: "t", ativo: true } }));

    await caso.executar({ perfil: perfilFake(), id: "r1" });
    const revogado = relatorios.salvar.mock.calls[0][0].compartilhamento;
    expect(revogado).toMatchObject({ ativo: false, tokenHash: null, tokenHashLegado: null, versao: 1 });
    expect(revogado).not.toHaveProperty("token");

    const erro = await capturarErro(caso.executar({ perfil: perfilFake({ role: "leitor", empresas: ["Outra"] }), id: "r1" }));
    expect(erro.status).toBe(404);
  });

  it("leitura pública por hash do token", async () => {
    const relatorios = mockRelatorioGateway();
    const caso = BuscarRelatorioPublico.criar(relatorios, SerializadorRelatorio.criar(mockArmazenamentoGateway()));
    expect((await capturarErro(caso.executar({ token: "x" }))).message).toBe("Este compartilhamento não existe ou foi revogado.");

    relatorios.buscarPorTokenCompartilhamento.mockResolvedValue(relatorioFake({ compartilhamento: { token: "x", ativo: true } }));
    const saida = await caso.executar({ token: "x" });
    expect(relatorios.buscarPorTokenCompartilhamento).toHaveBeenCalledWith(tokenHash("x"));
    expect(saida).not.toHaveProperty("compartilhamento");
  });
});

describe("ListarRelatorios", () => {
  it("filtra por acesso, ordena e pagina", async () => {
    const relatorios = mockRelatorioGateway();
    relatorios.listar.mockResolvedValue([
      relatorioFake({ id: "a", dataTratamento: "2026-03-01T00:00:00Z" }),
      relatorioFake({ id: "b", dataTratamento: "2026-03-03T00:00:00Z" }),
      relatorioFake({ id: "c", dataTratamento: "2026-03-02T00:00:00Z" }),
      relatorioFake({ id: "outra", empresa: "Outra" }),
      relatorioFake({ id: "excluido", excluidoEm: "2026-03-01T00:00:00Z" }),
    ]);
    const caso = ListarRelatorios.criar(
      CarregarRelatoriosFiltrados.criar(relatorios),
      SerializadorRelatorio.criar(mockArmazenamentoGateway()),
    );

    const saida = await caso.executar({
      perfil: perfilFake({ role: "leitor", empresas: ["Acme"] }),
      filtros: {},
      ordenar: "tratamento",
      pagina: 2,
      limite: 2,
    });

    expect(saida.itens.map((item) => item.id)).toEqual(["a"]);
    expect(saida.paginacao).toEqual({ pagina: 2, limite: 2, total: 3, totalPaginas: 2, temProximaPagina: false, temPaginaAnterior: true });
  });
});

describe("SerializadorRelatorio", () => {
  it("assina fotos e assinaturas quando há bucket", async () => {
    const serializador = SerializadorRelatorio.criar(mockArmazenamentoGateway(true));
    const saida = await serializador.comFotosAssinadas(relatorioFake({
      fotos: [{ url: "antiga", chave: "fumigacao/u1/f.png", nome: "f", contentType: "image/png" }],
    }));
    expect(saida.fotos?.[0].url).toBe("https://assinado/fumigacao/u1/f.png");
    expect(saida.assinaturas).toEqual([]);
  });
});
