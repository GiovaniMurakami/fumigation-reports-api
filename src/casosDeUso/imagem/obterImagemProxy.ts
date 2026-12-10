import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export const TAMANHO_MAXIMO_IMAGEM = 10 * 1024 * 1024;

export type ObterImagemProxyOutputDto = {
  contentType: string;
  conteudo: Buffer;
};

const erro = (mensagem: string, status: number) => ErroPersonalizado.criar({ mensagem, status });

/** Proxy de imagens do bucket (prefixo fumigacao/) para uso same-origin no front (ex.: PDFs). */
export class ObterImagemProxy implements CasoDeUso<{ url: string }, ObterImagemProxyOutputDto> {
  private constructor(private readonly armazenamento: ArmazenamentoGateway) {}

  public static criar(armazenamento: ArmazenamentoGateway) {
    return new ObterImagemProxy(armazenamento);
  }

  public async executar({ url: valorUrl }: { url: string }): Promise<ObterImagemProxyOutputDto> {
    let url: URL;
    try {
      url = new URL(valorUrl);
    } catch {
      throw erro("URL de imagem inválida.", StatusErro.erroParametro);
    }

    const hostPermitido = this.armazenamento.hostPublico();
    if (!hostPermitido || url.protocol !== "https:" || url.hostname !== hostPermitido || !url.pathname.startsWith("/fumigacao/")) {
      throw erro("A imagem deve pertencer ao bucket autorizado.", StatusErro.erroParametro);
    }

    const chave = decodeURIComponent(url.pathname.slice(1));
    const urlLeitura = url.search ? url.toString() : await this.armazenamento.assinarUrl(chave);
    if (!urlLeitura) throw erro("Armazenamento de imagens indisponível.", StatusErro.erroIndisponivel);

    const arquivo = await this.armazenamento.baixar(urlLeitura);
    if (!arquivo.ok) {
      throw erro("Não foi possível obter a imagem.", arquivo.status === 404 ? StatusErro.erroNaoEncontrado : StatusErro.erroGateway);
    }
    if (!arquivo.contentType.startsWith("image/")) throw erro("O conteúdo obtido não é uma imagem.", StatusErro.erroParametro);
    if (arquivo.contentLength > TAMANHO_MAXIMO_IMAGEM) throw erro("Imagem maior que 10 MB.", StatusErro.erroArquivoGrande);

    const conteudo = await arquivo.ler();
    if (!conteudo.length || conteudo.length > TAMANHO_MAXIMO_IMAGEM) {
      throw erro("Imagem vazia ou maior que 10 MB.", StatusErro.erroArquivoGrande);
    }
    return { contentType: arquivo.contentType, conteudo };
  }
}
