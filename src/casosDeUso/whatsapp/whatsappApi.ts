import crypto from "node:crypto";
import { v4 as uuid } from "uuid";
import { enviarObjeto } from "../../infra/services/s3Servico";
import { diaIsoSaoPaulo } from "./configuracao";

const TIPOS_FOTO = new Set(["image/jpeg", "image/png", "image/webp"]);

export type MensagemWebhook = {
  wamid: string;
  grupoId: string;
  de: string;
  nomePerfil: string;
  tipo: string;
  texto: string;
  timestamp: number;
  midiaId: string;
  mime: string;
};

export function assinaturaConfere(corpo: Buffer, cabecalho: string | undefined, segredo: string) {
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const recebido = cabecalho.slice("sha256=".length);
  const esperado = crypto.createHmac("sha256", segredo).update(corpo).digest("hex");
  if (recebido.length !== esperado.length) return false;
  return crypto.timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado));
}

export function tokenConfere(recebido: string, esperado: string) {
  const informado = Buffer.from(recebido);
  const configurado = Buffer.from(esperado);
  if (!esperado || informado.length !== configurado.length) return false;
  return crypto.timingSafeEqual(informado, configurado);
}

export function lerMensagensWebhook(corpo: unknown): MensagemWebhook[] {
  if (!corpo || typeof corpo !== "object") return [];
  const entradas = (corpo as { entry?: unknown }).entry;
  if (!Array.isArray(entradas)) return [];

  const mensagens: MensagemWebhook[] = [];
  for (const entrada of entradas) {
    const mudancas = (entrada as { changes?: unknown }).changes;
    if (!Array.isArray(mudancas)) continue;
    for (const mudanca of mudancas) {
      const valor = (mudanca as { value?: unknown }).value;
      if (!valor || typeof valor !== "object") continue;
      const bloco = valor as {
        contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
        messages?: unknown[];
        metadata?: { phone_number_id?: string };
      };
      const numeroConfigurado = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
      if (numeroConfigurado && bloco.metadata?.phone_number_id && bloco.metadata.phone_number_id !== numeroConfigurado) continue;

      const nomes = new Map((bloco.contacts || []).map((contato) => [contato.wa_id || "", contato.profile?.name || ""]));
      for (const item of bloco.messages || []) {
        if (!item || typeof item !== "object") continue;
        const mensagem = item as Record<string, any>;
        if (typeof mensagem.id !== "string" || typeof mensagem.from !== "string") continue;
        const conteudo = lerConteudo(mensagem);
        mensagens.push({
          wamid: mensagem.id,
          grupoId: typeof mensagem.group_id === "string" ? mensagem.group_id : typeof mensagem.context?.group_id === "string" ? mensagem.context.group_id : "",
          de: mensagem.from,
          nomePerfil: nomes.get(mensagem.from) || "",
          tipo: conteudo.tipo,
          texto: conteudo.texto,
          timestamp: Number(mensagem.timestamp) || Math.floor(Date.now() / 1000),
          midiaId: conteudo.midiaId,
          mime: conteudo.mime,
        });
      }
    }
  }
  return mensagens;
}

function lerConteudo(mensagem: Record<string, any>) {
  const tipo = typeof mensagem.type === "string" ? mensagem.type : "desconhecido";
  if (tipo === "text") return { tipo, texto: textoDe(mensagem.text?.body), midiaId: "", mime: "" };
  const midia = mensagem[tipo];
  if (!midia || typeof midia !== "object") return { tipo, texto: "", midiaId: "", mime: "" };
  const mime = typeof midia.mime_type === "string" ? midia.mime_type : "";
  return {
    tipo,
    texto: textoDe(midia.caption || midia.filename),
    midiaId: typeof midia.id === "string" ? midia.id : "",
    mime: tipo === "image" && !mime ? "image/jpeg" : mime,
  };
}

function textoDe(valor: unknown) {
  return typeof valor === "string" ? valor.slice(0, 4000) : "";
}

export function mimeDeFoto(mime: string) {
  const normalizado = mime.toLowerCase() === "image/jpg" ? "image/jpeg" : mime.toLowerCase();
  return TIPOS_FOTO.has(normalizado) ? normalizado : "";
}

export async function guardarFotoWhatsapp(params: { midiaId: string; mime: string; usuarioId: string; timestamp: number }) {
  const contentType = mimeDeFoto(params.mime);
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!contentType || !token || !params.midiaId || !params.usuarioId) return null;

  const versao = process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v22.0";
  const meta = await fetch(`https://graph.facebook.com/${versao}/${params.midiaId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!meta.ok) throw new Error(`A Meta não entregou a mídia (${meta.status}).`);
  const descricao = await meta.json() as { url?: string; mime_type?: string };
  if (!descricao.url) throw new Error("A Meta não informou a URL da mídia.");

  const arquivo = await fetch(descricao.url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!arquivo.ok) throw new Error(`Falha ao baixar a mídia (${arquivo.status}).`);
  const tamanho = Number(arquivo.headers.get("content-length") || 0);
  if (tamanho > 10 * 1024 * 1024) throw new Error("Foto maior que 10 MB.");
  const corpo = Buffer.from(await arquivo.arrayBuffer());
  if (!corpo.length || corpo.length > 10 * 1024 * 1024) throw new Error("Foto vazia ou maior que 10 MB.");

  const tipoFinal = mimeDeFoto(descricao.mime_type || contentType) || contentType;
  const extensao = tipoFinal === "image/png" ? "png" : tipoFinal === "image/webp" ? "webp" : "jpg";
  const chave = `fumigacao/${params.usuarioId}/${diaIsoSaoPaulo(new Date(params.timestamp * 1000))}/${uuid()}.${extensao}`;
  return enviarObjeto({ chave, corpo, contentType: tipoFinal });
}
