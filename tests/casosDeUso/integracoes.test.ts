import { ConsultarEstoqueDisponivel } from "../../src/casosDeUso/estoque/consultarEstoqueDisponivel";
import { ObterImagemProxy } from "../../src/casosDeUso/imagem/obterImagemProxy";
import { GerarUrlUpload } from "../../src/casosDeUso/upload/gerarUrlUpload";
import { capturarErro, mockArmazenamentoGateway, mockEstoqueGateway } from "../mocks/gateways";

describe("ConsultarEstoqueDisponivel", () => {
  it("sem integração configurada devolve lista vazia", async () => {
    expect(await ConsultarEstoqueDisponivel.criar(mockEstoqueGateway()).executar({ authorization: "" }))
      .toEqual({ itens: [], mensagem: "Integração de estoque não configurada." });
  });

  it("repassa sucesso e erros com o status do estoque", async () => {
    const estoque = mockEstoqueGateway();
    const caso = ConsultarEstoqueDisponivel.criar(estoque);

    estoque.consultarDisponivel.mockResolvedValue({ configurado: true, ok: true, status: 200, data: { itens: [1] } });
    expect(await caso.executar({ authorization: "Bearer x", lote: "L1" })).toEqual({ itens: [1] });
    expect(estoque.consultarDisponivel).toHaveBeenCalledWith({ authorization: "Bearer x", lote: "L1" });

    estoque.consultarDisponivel.mockResolvedValue({ configurado: true, ok: false, status: 403, data: {} });
    const erro = await capturarErro(caso.executar({ authorization: "" }));
    expect(erro.status).toBe(403);
    expect(erro.message).toBe("Falha ao consultar estoque.");
  });

  it("falha de rede → 502", async () => {
    const estoque = mockEstoqueGateway();
    estoque.consultarDisponivel.mockRejectedValue(new Error("ECONNREFUSED"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const erro = await capturarErro(ConsultarEstoqueDisponivel.criar(estoque).executar({ authorization: "" }));
    expect(erro.status).toBe(502);
    expect(erro.message).toBe("Estoque indisponível no momento.");
  });
});

describe("GerarUrlUpload", () => {
  it("bucket ausente → 503", async () => {
    const erro = await capturarErro(GerarUrlUpload.criar(mockArmazenamentoGateway()).executar({ usuarioId: "u1", nome: "a.png", contentType: "image/png" }));
    expect(erro.status).toBe(503);
    expect(erro.message).toBe("Bucket S3 não configurado.");
  });

  it("gera chave única por upload", async () => {
    const armazenamento = mockArmazenamentoGateway(true);
    armazenamento.gerarUrlUpload.mockResolvedValue({ uploadUrl: "up", chave: "k", url: "u" });
    await GerarUrlUpload.criar(armazenamento).executar({ usuarioId: "u1", nome: "a.png", contentType: "image/png" });
    expect(armazenamento.gerarUrlUpload).toHaveBeenCalledWith(expect.objectContaining({ usuarioId: "u1", chaveId: expect.any(String) }));
  });
});

describe("ObterImagemProxy", () => {
  const base = "https://bucket-teste.s3.us-east-1.amazonaws.com";
  const arquivo = (parcial: Record<string, unknown> = {}) => ({
    ok: true,
    status: 200,
    contentType: "image/png",
    contentLength: 3,
    ler: async () => Buffer.from([1, 2, 3]),
    ...parcial,
  });

  it("recusa URL inválida ou fora do bucket", async () => {
    const caso = ObterImagemProxy.criar(mockArmazenamentoGateway(true));
    expect((await capturarErro(caso.executar({ url: "nada" }))).message).toBe("URL de imagem inválida.");
    expect((await capturarErro(caso.executar({ url: "https://outro.com/fumigacao/a.png" }))).message)
      .toBe("A imagem deve pertencer ao bucket autorizado.");
    expect((await capturarErro(caso.executar({ url: `${base}/outra-pasta/a.png` }))).status).toBe(400);
  });

  it("assina URL sem query e devolve o conteúdo", async () => {
    const armazenamento = mockArmazenamentoGateway(true);
    armazenamento.baixar.mockResolvedValue(arquivo());
    const saida = await ObterImagemProxy.criar(armazenamento).executar({ url: `${base}/fumigacao/u1/a%20b.png` });
    expect(armazenamento.assinarUrl).toHaveBeenCalledWith("fumigacao/u1/a b.png");
    expect(saida).toEqual({ contentType: "image/png", conteudo: Buffer.from([1, 2, 3]) });
  });

  it("mapeia falhas do download", async () => {
    const armazenamento = mockArmazenamentoGateway(true);
    const caso = ObterImagemProxy.criar(armazenamento);
    const url = `${base}/fumigacao/u1/a.png?X-Amz=1`;

    armazenamento.baixar.mockResolvedValue(arquivo({ ok: false, status: 404 }));
    expect((await capturarErro(caso.executar({ url }))).status).toBe(404);
    armazenamento.baixar.mockResolvedValue(arquivo({ ok: false, status: 500 }));
    expect((await capturarErro(caso.executar({ url }))).status).toBe(502);
    armazenamento.baixar.mockResolvedValue(arquivo({ contentType: "text/html" }));
    expect((await capturarErro(caso.executar({ url }))).message).toBe("O conteúdo obtido não é uma imagem.");
    armazenamento.baixar.mockResolvedValue(arquivo({ contentLength: 11 * 1024 * 1024 }));
    expect((await capturarErro(caso.executar({ url }))).status).toBe(413);
    armazenamento.baixar.mockResolvedValue(arquivo({ ler: async () => Buffer.alloc(0) }));
    expect((await capturarErro(caso.executar({ url }))).message).toBe("Imagem vazia ou maior que 10 MB.");
    expect(armazenamento.assinarUrl).not.toHaveBeenCalled();
  });
});
