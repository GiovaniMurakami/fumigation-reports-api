export type UrlUpload = {
  uploadUrl: string;
  chave: string;
  url: string;
};

export type ArquivoRemoto = {
  ok: boolean;
  status: number;
  contentType: string;
  contentLength: number;
  ler(): Promise<Buffer>;
};

export interface ArmazenamentoGateway {
  configurado(): boolean;
  /** Host público do bucket (vazio quando não há bucket configurado). */
  hostPublico(): string;
  gerarUrlUpload(input: { usuarioId: string; nome: string; contentType: string; chaveId: string }): Promise<UrlUpload | null>;
  assinarUrl(chave: string): Promise<string | null>;
  baixar(url: string): Promise<ArquivoRemoto>;
}
