/** Heurística para priorizar o Certificado de Execução de Serviço entre as fotos do pacote. */

export type CandidatoFoto = {
  index: number;
  bytes: Uint8Array;
  format: "jpeg" | "png" | "webp";
};

export function dimensoesJpeg(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (length < 2) break;
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      if (width > 0 && height > 0) return { width, height };
    }
    i += 2 + length;
  }
  return null;
}

/**
 * Pontua candidatos: certificado costuma ser a última foto do pacote e, muitas vezes,
 * um enquadramento de documento (menor resolução que a evidência do celular).
 */
export function ranquearCandidatosCertificado(candidatos: CandidatoFoto[]) {
  const ultimo = candidatos.length - 1;
  return [...candidatos]
    .map((candidato) => {
      const dims = candidato.format === "jpeg" ? dimensoesJpeg(candidato.bytes) : null;
      const pixels = dims ? dims.width * dims.height : 8_000_000;
      const portrait = dims ? dims.height >= dims.width : false;
      const documentoProvavel = pixels > 0 && pixels <= 3_000_000;
      const posicaoDoFim = ultimo - candidato.index;
      let score = 0;
      // Últimas fotos do pacote (técnico fotografa o certificado no fim)
      score += Math.max(0, 40 - posicaoDoFim * 8);
      if (documentoProvavel) score += 35;
      if (portrait) score += 10;
      // Evita mandar evidência enorme como primeira imagem
      if (pixels > 6_000_000) score -= 15;
      return { ...candidato, score, documentoProvavel };
    })
    .sort((a, b) => b.score - a.score || b.index - a.index);
}

export function selecionarFotosParaVisao(candidatos: CandidatoFoto[], limite = 4) {
  const ranqueados = ranquearCandidatosCertificado(candidatos);
  const escolhidos: CandidatoFoto[] = [];
  const certificado = ranqueados.find((item) => item.documentoProvavel) || ranqueados[0];
  if (certificado) escolhidos.push(certificado);

  for (const item of ranqueados) {
    if (escolhidos.length >= limite) break;
    if (escolhidos.some((atual) => atual.index === item.index)) continue;
    escolhidos.push(item);
  }

  // Certificado primeiro na lista enviada ao modelo
  return escolhidos;
}
