import { grupoIdDoZip, parseChatExport, type MensagemExportada } from "./importarZip";
import { segmentarRelatorios } from "./segmentarRelatorios";

const MAX_CHAT_CHARS = 50 * 1024 * 1024;

export type PacotePreviaApi = {
  id: number;
  de: string;
  nomePerfil: string;
  inicio: number;
  fim: number;
  tipoControle: string;
  clienteAncora: string;
  ancora: string;
  textos: string[];
  anexos: string[];
  fotos: number;
  alerta: boolean;
};

export function segmentarChatExport(opcoes: {
  chat: string;
  empresa: string;
  desde?: Date;
  caminhoZipRotulo?: string;
}) {
  const chat = String(opcoes.chat || "");
  if (!chat.trim()) throw new Error("Chat vazio.");
  if (chat.length > MAX_CHAT_CHARS) throw new Error(`_chat.txt excede ${MAX_CHAT_CHARS} caracteres.`);

  const empresa = opcoes.empresa.trim();
  if (!empresa) throw new Error("Informe a empresa.");

  const mensagens = parseChatExport(chat, opcoes.desde);
  const pacotes = montarPacotes(mensagens);
  const grupoId = grupoIdDoZip(empresa, opcoes.caminhoZipRotulo || empresa);

  return {
    grupoId,
    mensagens: mensagens.length,
    fotos: mensagens.filter((m) => m.tipo === "image").length,
    textos: mensagens.filter((m) => m.tipo === "text").length,
    pacotes,
    alertas: pacotes.filter((p) => p.alerta).length,
    porTipo: contar(pacotes.map((p) => p.tipoControle || "(sem tipo)")),
    porTecnico: contar(pacotes.map((p) => p.nomePerfil || p.de)),
  };
}

function montarPacotes(mensagens: MensagemExportada[]): PacotePreviaApi[] {
  return segmentarRelatorios(
    mensagens.map((mensagem) => ({
      ...mensagem,
      grupoId: "zip",
      midia: mensagem.tipo === "image" ? { nome: mensagem.anexo } : undefined,
    })),
  ).map((segmento, index) => {
    const primeira = segmento.mensagens[0];
    const ultima = segmento.mensagens[segmento.mensagens.length - 1];
    const anexos = segmento.mensagens
      .filter((item) => item.tipo === "image" && item.anexo)
      .map((item) => item.anexo as string);
    const tipoControle = segmento.tipoControle || "";
    return {
      id: index + 1,
      de: primeira.de,
      nomePerfil: primeira.nomePerfil,
      inicio: primeira.timestamp,
      fim: ultima.timestamp,
      tipoControle,
      clienteAncora: segmento.clienteAncora,
      ancora: segmento.ancora?.texto || "",
      textos: segmento.mensagens.map((item) => item.texto).filter(Boolean),
      anexos,
      fotos: anexos.length,
      alerta: !tipoControle || anexos.length === 0,
    };
  });
}

function contar(valores: string[]) {
  const mapa = new Map<string, number>();
  for (const valor of valores) {
    mapa.set(valor, (mapa.get(valor) || 0) + 1);
  }
  return [...mapa.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([nome, quantidade]) => ({ nome, quantidade }));
}
