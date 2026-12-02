import { conectarMongo } from "./infra/mongodb/conexao";
import { processarMensagensWhatsapp } from "./casosDeUso/whatsapp/processarMensagens";

export async function handler() {
  if (!process.env.WHATSAPP_ACCESS_TOKEN?.trim() || !process.env.WHATSAPP_USUARIO_ID?.trim()) {
    return { ignorado: true };
  }
  await conectarMongo();
  return processarMensagensWhatsapp({ limitePacotes: 30 });
}
