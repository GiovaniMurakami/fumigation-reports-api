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

const PARAMETROS_ASSINATURA = ["X-Amz-Algorithm", "X-Amz-Credential", "X-Amz-Date", "X-Amz-Expires", "X-Amz-Signature"];

/** Data SigV4 (AAAAMMDDTHHMMSSZ) + X-Amz-Expires ainda no futuro. */
export function urlPreAssinadaVigente(url: URL, agora = Date.now()) {
  const params = url.searchParams;
  if (!PARAMETROS_ASSINATURA.every((nome) => params.get(nome))) return false;
  const data = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(params.get("X-Amz-Date") || "");
  const expira = Number(params.get("X-Amz-Expires"));
  if (!data || !Number.isInteger(expira) || expira <= 0) return false;
  const [, ano, mes, dia, hora, minuto, segundo] = data.map(Number);
  const assinadaEm = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo);
  return assinadaEm <= agora + 5 * 60 * 1000 && assinadaEm + expira * 1000 > agora;
}

/**
 * Proxy público (usado em <img> e PDFs) apenas para URLs pré-assinadas vigentes do bucket no prefixo
 * fumigacao/. A URL é baixada como veio — quem valida a assinatura é o S3; a API nunca assina chaves arbitrárias.
 */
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
    if (
      !hostPermitido
      || url.protocol !== "https:"
      || url.hostname !== hostPermitido
      || url.port
      || url.username
      || url.password
      || !url.pathname.startsWith("/fumigacao/")
    ) {
      throw erro("A imagem deve pertencer ao bucket autorizado.", StatusErro.erroParametro);
    }
    if (!urlPreAssinadaVigente(url)) {
      throw erro("Link da imagem inválido ou expirado. Recarregue a página.", StatusErro.erroParametro);
    }

    const arquivo = await this.armazenamento.baixar(url.toString());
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
