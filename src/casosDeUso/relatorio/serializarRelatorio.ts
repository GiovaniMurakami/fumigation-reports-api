import { assinarUrlObjeto } from "../../infra/services/s3Servico";
import { urlPublicaCompartilhamento } from "./compartilharRelatorio";

export const semInternos = (doc: any, opcoes: { incluirLinkCompartilhamento?: boolean } = {}) => {
  const item = doc.toObject ? doc.toObject() : doc;
  const { _id, usuarioId, compartilhamento, ...publico } = item;
  if (opcoes.incluirLinkCompartilhamento) {
    const ativo = Boolean(compartilhamento?.ativo && compartilhamento?.token);
    publico.compartilhamentoAtivo = ativo;
    publico.linkCompartilhamento = ativo
      ? urlPublicaCompartilhamento(String(compartilhamento.token))
      : "";
  }
  return publico;
};

export const comFotosAssinadas = async (
  doc: any,
  opcoes: { incluirLinkCompartilhamento?: boolean } = {},
) => {
  const publico = semInternos(doc, opcoes);
  if (!process.env.AWS_S3_BUCKET) return publico;

  publico.fotos = await Promise.all((publico.fotos || []).map(async (foto: any) => ({
    ...foto,
    url: await assinarUrlObjeto(foto.chave) || foto.url,
  })));
  publico.assinaturas = await Promise.all((publico.assinaturas || []).map(async (assinatura: any) => ({
    ...assinatura,
    url: await assinarUrlObjeto(assinatura.chave) || assinatura.url,
  })));

  return publico;
};
