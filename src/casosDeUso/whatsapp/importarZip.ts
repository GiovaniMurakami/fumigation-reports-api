import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { v4 as uuid } from "uuid";
import yauzl, { type Entry, type ZipFile } from "yauzl";
import { WhatsappMensagem } from "../../infra/mongodb/modelos";
import { enviarObjeto } from "../../infra/services/s3Servico";
import { diaIsoSaoPaulo, limparNomePerfil, slugRemetente } from "./configuracao";
import { segmentarRelatorios } from "./segmentarRelatorios";
import { mimeDeFoto } from "./whatsappApi";

const openZip = promisify(yauzl.open) as (file: string, options: yauzl.Options) => Promise<ZipFile>;

export type MensagemExportada = {
  wamid: string;
  timestamp: number;
  remetenteBruto: string;
  nomePerfil: string;
  de: string;
  texto: string;
  tipo: "text" | "image" | "ignorada";
  anexo?: string;
};

export type OpcoesImportacaoZip = {
  caminhoZip: string;
  empresa: string;
  grupoId?: string;
  desde?: Date;
  usuarioId: string;
  dryRun?: boolean;
  onProgresso?: (feito: number, total: number, etapa: string) => void;
};

const LINHA_MENSAGEM = /^\[(\d{2})\/(\d{2})\/(\d{2,4}), (\d{2}):(\d{2})(?::(\d{2}))?\] ([^:]+): (.*)$/;
const ANEXO = /<attached:\s*([^>]+)>/i;
export const MAX_CHAT_BYTES = 50 * 1024 * 1024;
export const MAX_FOTO_BYTES = 10 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 50_000;
const SISTEMA = [
  /messages and calls are end-to-end encrypted/i,
  /created this group/i,
  /added you/i,
  /changed the (subject|group description|group icon)/i,
  /left$/i,
  /removed /i,
  /you're now an admin/i,
  /security code changed/i,
];

export function grupoIdDoZip(empresa: string, caminhoZip: string) {
  const slug = slugRemetente(empresa || path.basename(caminhoZip, ".zip"));
  return `zip:${slug}`;
}

export function parseChatExport(conteudo: string, desde?: Date): MensagemExportada[] {
  const texto = conteudo.replace(/\u200e|\u200f/g, "");
  const linhas = texto.split(/\r?\n/);
  const brutas: Array<{ data: string; hora: string; remetente: string; corpo: string }> = [];
  let atual: { data: string; hora: string; remetente: string; corpo: string } | null = null;

  for (const linha of linhas) {
    const match = LINHA_MENSAGEM.exec(linha);
    if (match) {
      if (atual) brutas.push(atual);
      atual = {
        data: `${match[1]}/${match[2]}/${match[3]}`,
        hora: `${match[4]}:${match[5]}:${match[6] || "00"}`,
        remetente: match[7].trim(),
        corpo: match[8] || "",
      };
      continue;
    }
    if (atual) atual.corpo += `\n${linha}`;
  }
  if (atual) brutas.push(atual);

  const desdeEpoch = desde ? Math.floor(desde.getTime() / 1000) : 0;
  const mensagens: MensagemExportada[] = [];

  for (const item of brutas) {
    const timestamp = dataHoraParaEpoch(item.data, item.hora);
    if (!timestamp || (desdeEpoch && timestamp < desdeEpoch)) continue;

    const corpo = item.corpo.trim();
    if (!corpo || SISTEMA.some((padrao) => padrao.test(corpo))) continue;

    const anexoMatch = corpo.match(ANEXO);
    const anexo = anexoMatch?.[1]?.trim() || "";
    const textoLimpo = corpo.replace(ANEXO, "").replace(/\s+/g, " ").trim();
    const nomeArquivo = path.basename(anexo);
    const upper = nomeArquivo.toUpperCase();

    if (anexo && (upper.includes("VIDEO") || upper.includes("AUDIO") || upper.includes("PTT") || upper.includes("STICKER"))) {
      continue;
    }

    const isFoto = Boolean(anexo && (upper.includes("PHOTO") || /\.(jpe?g|png|webp)$/i.test(nomeArquivo)));
    const tipo: MensagemExportada["tipo"] = isFoto ? "image" : anexo ? "ignorada" : "text";
    if (tipo === "ignorada") continue;
    if (tipo === "text" && !textoLimpo) continue;

    const nomePerfil = limparNomePerfil(item.remetente);
    const de = slugRemetente(item.remetente);
    const chaveEstavel = isFoto
      ? `${de}:${timestamp}:${nomeArquivo}`
      : `${de}:${timestamp}:${textoLimpo.slice(0, 120)}`;
    const wamid = `zip:${crypto.createHash("sha1").update(chaveEstavel).digest("hex")}`;

    mensagens.push({
      wamid,
      timestamp,
      remetenteBruto: item.remetente,
      nomePerfil,
      de,
      texto: textoLimpo.slice(0, 4000),
      tipo,
      anexo: isFoto ? nomeArquivo : undefined,
    });
  }

  return mensagens;
}

function dataHoraParaEpoch(data: string, hora: string) {
  const [dia, mes, anoBruto] = data.split("/").map(Number);
  const [hh, mm, ss] = hora.split(":").map(Number);
  if (![dia, mes, anoBruto, hh, mm, ss].every((n) => Number.isFinite(n))) return 0;
  const ano = anoBruto >= 100 ? anoBruto : anoBruto >= 70 ? 1900 + anoBruto : 2000 + anoBruto;
  const iso = `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}-03:00`;
  const epoch = Date.parse(iso);
  return Number.isNaN(epoch) ? 0 : Math.floor(epoch / 1000);
}

export type ZipIndexado = {
  zip: ZipFile;
  porNome: Map<string, Entry>;
  chat?: Entry;
};

export async function abrirZipIndexado(caminhoZip: string): Promise<ZipIndexado> {
  const zip = await openZip(caminhoZip, { lazyEntries: true, autoClose: false });
  const porNome = new Map<string, Entry>();
  let chat: Entry | undefined;
  let contagem = 0;

  await new Promise<void>((resolve, reject) => {
    zip.readEntry();
    zip.on("entry", (entry: Entry) => {
      if (/\/$/.test(entry.fileName)) {
        zip.readEntry();
        return;
      }
      contagem += 1;
      if (contagem > MAX_ZIP_ENTRIES) {
        reject(new Error(`ZIP com mais de ${MAX_ZIP_ENTRIES} arquivos.`));
        return;
      }
      const base = path.basename(entry.fileName);
      porNome.set(base.toLowerCase(), entry);
      if (/(^|\/)_chat\.txt$/i.test(entry.fileName)) chat = entry;
      zip.readEntry();
    });
    zip.on("end", () => resolve());
    zip.on("error", reject);
  });

  return { zip, porNome, chat };
}

export function lerEntrada(zip: ZipFile, entry: Entry, maxBytes: number) {
  if (typeof entry.uncompressedSize === "number" && entry.uncompressedSize > maxBytes) {
    return Promise.reject(new Error(`Arquivo ${path.basename(entry.fileName)} excede ${maxBytes} bytes.`));
  }

  return new Promise<Buffer>((resolve, reject) => {
    zip.openReadStream(entry, (erro, stream) => {
      if (erro || !stream) {
        reject(erro || new Error("Não foi possível ler a entrada do ZIP."));
        return;
      }
      const pedacos: Buffer[] = [];
      let total = 0;
      stream.on("data", (chunk) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buffer.length;
        if (total > maxBytes) {
          stream.destroy();
          reject(new Error(`Arquivo ${path.basename(entry.fileName)} excede ${maxBytes} bytes.`));
          return;
        }
        pedacos.push(buffer);
      });
      stream.on("end", () => resolve(Buffer.concat(pedacos)));
      stream.on("error", reject);
    });
  });
}

export async function lerChatDoZip(caminhoZip: string) {
  const indexado = await abrirZipIndexado(caminhoZip);
  try {
    if (!indexado.chat) throw new Error("O ZIP não contém _chat.txt.");
    const buffer = await lerEntrada(indexado.zip, indexado.chat, MAX_CHAT_BYTES);
    return buffer.toString("utf8");
  } finally {
    indexado.zip.close();
  }
}

export async function importarMensagensDoZip(opcoes: OpcoesImportacaoZip) {
  if (!fs.existsSync(opcoes.caminhoZip)) throw new Error(`ZIP não encontrado: ${opcoes.caminhoZip}`);

  const indexado = await abrirZipIndexado(opcoes.caminhoZip);
  try {
    if (!indexado.chat) throw new Error("O ZIP não contém _chat.txt.");
    const chat = (await lerEntrada(indexado.zip, indexado.chat, MAX_CHAT_BYTES)).toString("utf8");
    const mensagens = parseChatExport(chat, opcoes.desde);
    const grupoId = opcoes.grupoId || grupoIdDoZip(opcoes.empresa, opcoes.caminhoZip);
    const pacotesPreview = resumirPacotes(mensagens);

    if (opcoes.dryRun) {
      return {
        grupoId,
        mensagens: mensagens.length,
        fotos: mensagens.filter((m) => m.tipo === "image").length,
        textos: mensagens.filter((m) => m.tipo === "text").length,
        novas: 0,
        jaExistentes: 0,
        fotosEnviadas: 0,
        pacotes: pacotesPreview.length,
        remetentes: contarRemetentes(mensagens),
        amostra: pacotesPreview.slice(0, 20),
      };
    }

    let novas = 0;
    let jaExistentes = 0;
    let fotosEnviadas = 0;
    const total = mensagens.length;

    for (let index = 0; index < mensagens.length; index += 1) {
      const mensagem = mensagens[index];
      opcoes.onProgresso?.(index + 1, total, "ingerindo");
      const existente = await WhatsappMensagem.exists({ wamid: mensagem.wamid });
      if (existente) {
        jaExistentes += 1;
        continue;
      }

      let midia: { idMeta: string; chave: string; nome: string; contentType: string; url: string } | undefined;
      if (mensagem.tipo === "image" && mensagem.anexo) {
        const entrada = indexado.porNome.get(mensagem.anexo.toLowerCase());
        let corpo: Buffer | null = null;
        if (entrada) {
          try {
            corpo = await lerEntrada(indexado.zip, entrada, MAX_FOTO_BYTES);
          } catch {
            corpo = null;
          }
        }
        if (!corpo?.length) {
          midia = { idMeta: "", chave: "", nome: mensagem.anexo, contentType: "image/jpeg", url: "" };
        } else {
          const contentType = mimeDeFoto(contentTypeDoArquivo(mensagem.anexo)) || "image/jpeg";
          const extensao = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
          const chave = `fumigacao/${opcoes.usuarioId}/${diaIsoSaoPaulo(new Date(mensagem.timestamp * 1000))}/${uuid()}.${extensao}`;
          const gravada = await enviarObjeto({ chave, corpo, contentType });
          if (gravada) {
            fotosEnviadas += 1;
            midia = {
              idMeta: "",
              chave: gravada.chave,
              nome: mensagem.anexo,
              contentType,
              url: gravada.url,
            };
          } else {
            midia = { idMeta: "", chave: "", nome: mensagem.anexo, contentType, url: "" };
          }
        }
      }

      await WhatsappMensagem.create({
        id: uuid(),
        wamid: mensagem.wamid,
        grupoId,
        empresa: opcoes.empresa,
        de: mensagem.de,
        nomePerfil: mensagem.nomePerfil,
        tipo: mensagem.tipo,
        texto: mensagem.texto,
        timestamp: mensagem.timestamp,
        midia,
        status: "recebida",
        motivo: "",
      });
      novas += 1;
    }

    return {
      grupoId,
      mensagens: mensagens.length,
      fotos: mensagens.filter((m) => m.tipo === "image").length,
      textos: mensagens.filter((m) => m.tipo === "text").length,
      novas,
      jaExistentes,
      fotosEnviadas,
      pacotes: pacotesPreview.length,
      remetentes: contarRemetentes(mensagens),
      amostra: pacotesPreview.slice(0, 20),
    };
  } finally {
    indexado.zip.close();
  }
}

function contentTypeDoArquivo(nome: string) {
  const lower = nome.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function contarRemetentes(mensagens: MensagemExportada[]) {
  const mapa = new Map<string, number>();
  for (const mensagem of mensagens) {
    mapa.set(mensagem.nomePerfil, (mapa.get(mensagem.nomePerfil) || 0) + 1);
  }
  return [...mapa.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([nome, quantidade]) => ({ nome, quantidade }));
}

export function resumirPacotes(mensagens: MensagemExportada[]) {
  return segmentarRelatorios(
    mensagens.map((mensagem) => ({
      ...mensagem,
      grupoId: "zip",
      midia: mensagem.tipo === "image" ? { nome: mensagem.anexo } : undefined,
    })),
  ).map((segmento) => {
    const primeira = segmento.mensagens[0];
    const ultima = segmento.mensagens[segmento.mensagens.length - 1];
    const anexos = segmento.mensagens
      .filter((item) => item.tipo === "image" && item.anexo)
      .map((item) => item.anexo as string);
    return {
      de: primeira.de,
      nomePerfil: primeira.nomePerfil,
      inicio: primeira.timestamp,
      fim: ultima.timestamp,
      textos: segmento.mensagens.map((item) => item.texto).filter(Boolean),
      fotos: anexos.length,
      anexos,
      tipoControle: segmento.tipoControle,
      clienteAncora: segmento.clienteAncora,
      ancora: segmento.ancora?.texto || "",
    };
  });
}
