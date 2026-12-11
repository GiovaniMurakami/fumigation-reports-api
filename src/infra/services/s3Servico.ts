import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { ArmazenamentoGateway, ArquivoRemoto, UrlUpload } from "../../dominio/gateway/armazenamentoGateway";

const regiao = () => process.env.AWS_S3_REGION || "us-east-1";
const bucket = () => process.env.AWS_S3_BUCKET || "";

/** Bucket privado: leitura e upload sempre via URLs pré-assinadas. */
export class S3Servico implements ArmazenamentoGateway {
  private cliente: S3Client | null = null;

  private constructor() {}

  public static criar() {
    return new S3Servico();
  }

  private obterCliente() {
    return this.cliente ??= new S3Client({
      region: regiao(),
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  public configurado() {
    return Boolean(bucket());
  }

  public hostPublico() {
    return bucket() ? `${bucket()}.s3.${regiao()}.amazonaws.com` : "";
  }

  public async gerarUrlUpload(input: { usuarioId: string; nome: string; contentType: string; tamanho: number; chaveId: string }): Promise<UrlUpload | null> {
    const nomeBucket = bucket();
    if (!nomeBucket) return null;

    const ext = input.nome.split(".").pop()?.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
    const chave = `fumigacao/${input.usuarioId}/${new Date().toISOString().slice(0, 10)}/${input.chaveId}.${ext}`;
    const uploadUrl = await getSignedUrl(
      this.obterCliente(),
      new PutObjectCommand({ Bucket: nomeBucket, Key: chave, ContentType: input.contentType, ContentLength: input.tamanho }),
      { expiresIn: 300, signableHeaders: new Set(["content-type", "content-length"]) },
    );

    return { uploadUrl, chave, url: `https://${nomeBucket}.s3.${regiao()}.amazonaws.com/${chave}` };
  }

  public async assinarUrl(chave: string) {
    const nomeBucket = bucket();
    if (!nomeBucket) return null;
    return getSignedUrl(
      this.obterCliente(),
      new GetObjectCommand({ Bucket: nomeBucket, Key: chave }),
      { expiresIn: 3600 },
    );
  }

  public async baixar(url: string): Promise<ArquivoRemoto> {
    const resposta = await fetch(url, { redirect: "error" });
    return {
      ok: resposta.ok,
      status: resposta.status,
      contentType: resposta.headers.get("content-type") || "",
      contentLength: Number(resposta.headers.get("content-length") || 0),
      ler: async () => Buffer.from(await resposta.arrayBuffer()),
    };
  }
}
