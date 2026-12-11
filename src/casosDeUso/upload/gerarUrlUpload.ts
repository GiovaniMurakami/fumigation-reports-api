import { v4 as uuid } from "uuid";
import type { ArmazenamentoGateway, UrlUpload } from "../../dominio/gateway/armazenamentoGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export type GerarUrlUploadInputDto = {
  usuarioId: string;
  nome: string;
  contentType: string;
  tamanho: number;
};

/** URL pré-assinada de upload no prefixo do usuário (fumigacao/<usuarioId>/...), presa ao tipo e tamanho informados. */
export class GerarUrlUpload implements CasoDeUso<GerarUrlUploadInputDto, UrlUpload> {
  private constructor(private readonly armazenamento: ArmazenamentoGateway) {}

  public static criar(armazenamento: ArmazenamentoGateway) {
    return new GerarUrlUpload(armazenamento);
  }

  public async executar(input: GerarUrlUploadInputDto): Promise<UrlUpload> {
    const url = await this.armazenamento.gerarUrlUpload({ ...input, chaveId: uuid() });
    if (!url) throw ErroPersonalizado.criar({ mensagem: "Bucket S3 não configurado.", status: StatusErro.erroIndisponivel });
    return url;
  }
}
