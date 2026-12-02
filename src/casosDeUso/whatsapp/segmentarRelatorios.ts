import { inferirTipoControleDeTexto } from "./configuracao";

/** Gap máximo entre fotos do mesmo burst (segundos). */
const GAP_FOTOS_SEGUNDOS = 3 * 60;
/** Gap máximo entre a última foto do burst e o texto âncora. */
const GAP_FOTO_ATE_ANCORA_SEGUNDOS = 25 * 60;
/** Fotos após a âncora (texto-primeiro), sem atravessar a próxima âncora. */
const GAP_ANCORA_ATE_FOTO_SEGUNDOS = 12 * 60;
/** Burst órfão sem texto: corta se o silêncio passar disso. */
const GAP_ORFAO_SEGUNDOS = 8 * 60;

export type MensagemSegmentavel = {
  id?: string;
  grupoId: string;
  de: string;
  nomePerfil?: string;
  tipo: string;
  texto: string;
  timestamp: number;
  midia?: unknown;
};

export type RelatorioSegmentado<T extends MensagemSegmentavel> = {
  mensagens: T[];
  ancora?: T;
  tipoControle: string;
  clienteAncora: string;
};

const LIXO = [
  /^this message was deleted/i,
  /^bom dia\b/i,
  /^boa tarde\b/i,
  /^boa noite\b/i,
  /^ok\b\.?$/i,
  /^obrigad/i,
  /^valeu\b/i,
  /^video omitted/i,
  /^image omitted/i,
  /quando inciar/i,
  /me avise/i,
  /^por\s*favor/i,
];

/**
 * Segmenta o chat em relatórios por âncora de texto.
 * - Fotos antes da âncora (mesmo remetente) entram no relatório.
 * - Fotos logo depois da âncora também entram, até a próxima âncora
 *   (padrão texto-primeiro), sem roubar o burst da âncora seguinte.
 */
export function segmentarRelatorios<T extends MensagemSegmentavel>(mensagens: T[]): RelatorioSegmentado<T>[] {
  const ordenadas = [...mensagens].sort(
    (a, b) => a.timestamp - b.timestamp || a.de.localeCompare(b.de) || a.grupoId.localeCompare(b.grupoId),
  );

  const porChave = new Map<string, T[]>();
  for (const mensagem of ordenadas) {
    const chave = `${mensagem.grupoId}::${mensagem.de}`;
    const lista = porChave.get(chave) || [];
    lista.push(mensagem);
    porChave.set(chave, lista);
  }

  const relatorios: RelatorioSegmentado<T>[] = [];
  for (const lista of porChave.values()) {
    relatorios.push(...segmentarRemetente(lista));
  }

  return relatorios.sort((a, b) => (a.mensagens[0]?.timestamp || 0) - (b.mensagens[0]?.timestamp || 0));
}

function segmentarRemetente<T extends MensagemSegmentavel>(mensagens: T[]): RelatorioSegmentado<T>[] {
  const ancoras = mensagens
    .map((mensagem, index) => ({ mensagem, index }))
    .filter(({ mensagem }) => ehAncora(mensagem));

  if (!ancoras.length) return segmentarOrfaos(mensagens);

  const usados = new Set<number>();
  const relatorios: RelatorioSegmentado<T>[] = [];

  for (let a = 0; a < ancoras.length; a += 1) {
    const { mensagem: ancora, index: indiceAncora } = ancoras[a];
    const inicioJanela = a > 0 ? ancoras[a - 1].index + 1 : 0;
    const fimJanela = a + 1 < ancoras.length ? ancoras[a + 1].index : mensagens.length;
    const indices = new Set<number>([indiceAncora]);

    // Burst imediatamente antes da âncora.
    coletarParaTras(mensagens, indiceAncora, inicioJanela, indices, usados);

    // Texto-primeiro: fotos depois da âncora, mas só até achar um novo burst
    // colado à próxima âncora (essas ficam para N+1).
    coletarParaFrente(mensagens, indiceAncora, fimJanela, indices, usados, a + 1 < ancoras.length ? ancoras[a + 1].index : -1);

    const selecionadas = [...indices]
      .sort((x, y) => x - y)
      .map((index) => {
        usados.add(index);
        return mensagens[index];
      });

    relatorios.push({
      mensagens: selecionadas,
      ancora,
      tipoControle: inferirTipoControleDeTexto(ancora.texto),
      clienteAncora: extrairClienteCarregamento(ancora.texto),
    });
  }

  const sobras = mensagens.filter((_, index) => !usados.has(index));
  if (sobras.length) relatorios.push(...segmentarOrfaos(sobras));
  return relatorios;
}

function coletarParaTras<T extends MensagemSegmentavel>(
  mensagens: T[],
  indiceAncora: number,
  inicioJanela: number,
  indices: Set<number>,
  usados: Set<number>,
) {
  let cursor = indiceAncora - 1;
  let referencia = mensagens[indiceAncora].timestamp;
  let fotosNoBurst = 0;

  while (cursor >= inicioJanela) {
    const candidata = mensagens[cursor];
    if (usados.has(cursor)) break;
    const delta = referencia - candidata.timestamp;

    if (ehFoto(candidata)) {
      const limite = fotosNoBurst > 0 ? GAP_FOTOS_SEGUNDOS : GAP_FOTO_ATE_ANCORA_SEGUNDOS;
      if (delta <= limite) {
        indices.add(cursor);
        referencia = candidata.timestamp;
        fotosNoBurst += 1;
        cursor -= 1;
        continue;
      }
      break;
    }

    if (temTextoUtil(candidata.texto) && !ehAncora(candidata) && delta <= GAP_FOTO_ATE_ANCORA_SEGUNDOS) {
      indices.add(cursor);
      referencia = candidata.timestamp;
      cursor -= 1;
      continue;
    }

    if (!temTextoUtil(candidata.texto) && delta <= GAP_FOTOS_SEGUNDOS) {
      cursor -= 1;
      continue;
    }
    break;
  }
}

function coletarParaFrente<T extends MensagemSegmentavel>(
  mensagens: T[],
  indiceAncora: number,
  fimJanela: number,
  indices: Set<number>,
  usados: Set<number>,
  indiceProximaAncora: number,
) {
  let cursor = indiceAncora + 1;
  let referencia = mensagens[indiceAncora].timestamp;

  while (cursor < fimJanela) {
    const candidata = mensagens[cursor];
    if (usados.has(cursor)) break;

    // Se a próxima âncora existe e esta foto está mais perto dela do que desta,
    // deixa para a âncora seguinte (burst antes de N+1).
    if (indiceProximaAncora >= 0 && ehFoto(candidata)) {
      const distAtual = candidata.timestamp - mensagens[indiceAncora].timestamp;
      const distProx = mensagens[indiceProximaAncora].timestamp - candidata.timestamp;
      if (distProx <= distAtual && distProx <= GAP_FOTO_ATE_ANCORA_SEGUNDOS) break;
    }

    if (ehFoto(candidata) && candidata.timestamp - referencia <= GAP_ANCORA_ATE_FOTO_SEGUNDOS) {
      indices.add(cursor);
      referencia = candidata.timestamp;
      cursor += 1;
      continue;
    }

    if (!temTextoUtil(candidata.texto) && candidata.timestamp - referencia <= GAP_FOTOS_SEGUNDOS) {
      cursor += 1;
      continue;
    }
    break;
  }
}

function segmentarOrfaos<T extends MensagemSegmentavel>(mensagens: T[]): RelatorioSegmentado<T>[] {
  if (!mensagens.length) return [];
  const pacotes: T[][] = [];
  for (const mensagem of mensagens) {
    if (!ehFoto(mensagem) && !temTextoUtil(mensagem.texto)) continue;
    const atual = pacotes[pacotes.length - 1];
    const ultima = atual?.[atual.length - 1];
    if (ultima && mensagem.timestamp - ultima.timestamp <= GAP_ORFAO_SEGUNDOS) {
      atual.push(mensagem);
    } else {
      pacotes.push([mensagem]);
    }
  }
  return pacotes.map((grupo) => {
    const textos = grupo.map((item) => item.texto).filter(Boolean);
    return {
      mensagens: grupo,
      tipoControle: inferirTipoControleDeTexto(textos.join("\n")),
      clienteAncora: extrairClienteCarregamento(textos.join("\n")),
    };
  });
}

export function ehAncora(mensagem: MensagemSegmentavel) {
  const texto = limparTexto(mensagem.texto);
  if (!texto || LIXO.some((re) => re.test(texto))) return false;
  if (ehFoto(mensagem) && !texto) return false;

  // Fechamento clássico de carregamento
  if (
    /inspecion\w*.{0,40}expurg/i.test(texto)
    || /expurg\w*.{0,40}inspecion/i.test(texto)
    || /carregament\w*.{0,40}(inspecion|expurg)/i.test(texto)
  ) {
    return true;
  }

  // Fechamento explícito
  if (/\bfinalizad[oa]\b/i.test(texto) && texto.length >= 12) return true;

  const tipo = inferirTipoControleDeTexto(texto);
  if (!tipo) return false;

  // Evita micro-âncoras: precisa de descrição mínima do serviço
  if (texto.length < 16) return false;
  // Preferir frases com local/atividade (EDF, armazém, cliente, troca, etc.)
  if (
    /\bedf\b|\barmaz|\bsilo|\bcliente|\btroca\b|\blavagem\b|\bpulveriza|\blimpeza|\baera|\bsolda\b|\breparo\b|\binstala|\bmanuten|\bnebul|\bmata[\s-]?mato|\broedor|\bdt\s*\d/i.test(texto)
  ) {
    return true;
  }
  return texto.length >= 28;
}

function ehFoto(mensagem: MensagemSegmentavel) {
  return mensagem.tipo === "image" || Boolean(mensagem.midia);
}

function temTextoUtil(texto: string) {
  const limpo = limparTexto(texto);
  if (!limpo) return false;
  if (LIXO.some((re) => re.test(limpo))) return false;
  return limpo.length >= 3;
}

function limparTexto(texto: string) {
  return String(texto || "")
    .replace(/\[[0-9/,:\s]+\]\s*~?\s*[^:]+:\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extrairClienteCarregamento(texto: string) {
  const limpo = limparTexto(texto);
  const match =
    limpo.match(/^(.+?),\s*carregament/i)
    || limpo.match(/^(.+?)\s+carregament\w*\s+inspecion/i)
    || limpo.match(/^(.+?)\s+inspecion/i);
  return (match?.[1] || "").trim().slice(0, 160);
}

export function segmentarComoPacotes<T extends MensagemSegmentavel>(mensagens: T[]): T[][] {
  return segmentarRelatorios(mensagens).map((item) => item.mensagens);
}
