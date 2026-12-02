import { v4 as uuid } from "uuid";
import { WhatsappMensagem } from "../../infra/mongodb/modelos";
import { MOTIVO_GRUPO, obterGrupos, somenteDigitos } from "./configuracao";
import { guardarFotoWhatsapp, type MensagemWebhook, mimeDeFoto } from "./whatsappApi";

export async function receberMensagens(mensagens: MensagemWebhook[]) {
  let novas = 0;
  for (const mensagem of mensagens) {
    const existente = await WhatsappMensagem.exists({ wamid: mensagem.wamid });
    if (existente) continue;

    const grupos = obterGrupos();
    const empresa = grupos[mensagem.grupoId] || "";
    const foraDeGrupo = !mensagem.grupoId;
    const grupoConhecido = Boolean(empresa);
    const usuarioId = process.env.WHATSAPP_USUARIO_ID?.trim() || "";
    const midia = await guardarMidia(mensagem, usuarioId);

    await WhatsappMensagem.create({
      id: uuid(),
      wamid: mensagem.wamid,
      grupoId: mensagem.grupoId,
      empresa,
      de: somenteDigitos(mensagem.de),
      nomePerfil: mensagem.nomePerfil.slice(0, 120),
      tipo: mensagem.tipo,
      texto: mensagem.texto,
      timestamp: mensagem.timestamp,
      midia,
      status: foraDeGrupo ? "ignorada" : grupoConhecido ? "recebida" : "pendente",
      motivo: foraDeGrupo ? "Mensagem fora de grupo." : grupoConhecido ? "" : MOTIVO_GRUPO,
    });
    novas += 1;
  }
  return { recebidas: novas };
}

async function guardarMidia(mensagem: MensagemWebhook, usuarioId: string) {
  if (!mensagem.midiaId || !mimeDeFoto(mensagem.mime)) {
    return mensagem.midiaId ? { idMeta: mensagem.midiaId, chave: "", nome: "", contentType: mensagem.mime, url: "" } : undefined;
  }

  try {
    const gravada = await guardarFotoWhatsapp({
      midiaId: mensagem.midiaId,
      mime: mensagem.mime,
      usuarioId,
      timestamp: mensagem.timestamp,
    });
    return {
      idMeta: mensagem.midiaId,
      chave: gravada?.chave || "",
      nome: gravada?.chave.split("/").pop() || "",
      contentType: mimeDeFoto(mensagem.mime),
      url: gravada?.url || "",
    };
  } catch (error) {
    console.error("Falha ao guardar foto do WhatsApp", mensagem.wamid, error instanceof Error ? error.message : error);
    return { idMeta: mensagem.midiaId, chave: "", nome: "", contentType: mimeDeFoto(mensagem.mime), url: "" };
  }
}
