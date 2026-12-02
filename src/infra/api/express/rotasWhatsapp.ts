import { Express, Request, Response } from "express";
import { z } from "zod";
import { WhatsappMensagem } from "../../mongodb/modelos";
import { autenticarJwt } from "./middlewares/autenticarJwt";
import { diaProcessamentoSchema, processarMensagensWhatsapp } from "../../../casosDeUso/whatsapp/processarMensagens";
import { receberMensagens } from "../../../casosDeUso/whatsapp/receberMensagens";
import { modeloBedrock, obterGrupos, obterTecnicos } from "../../../casosDeUso/whatsapp/configuracao";
import { segmentarChatExport } from "../../../casosDeUso/whatsapp/previaSegmentar";
import { assinaturaConfere, lerMensagensWebhook, tokenConfere } from "../../../casosDeUso/whatsapp/whatsappApi";

type ExigirAdmin = (req: Request, res: Response) => Promise<unknown>;

const previaSegmentarSchema = z.object({
  chat: z.string().min(1).max(50 * 1024 * 1024),
  empresa: z.string().trim().min(1).max(160),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function registrarRotasWhatsapp(app: Express, exigirAdmin: ExigirAdmin) {
  app.get("/whatsapp/webhook", (req, res) => {
    const modo = typeof req.query["hub.mode"] === "string" ? req.query["hub.mode"] : "";
    const token = typeof req.query["hub.verify_token"] === "string" ? req.query["hub.verify_token"] : "";
    const desafio = typeof req.query["hub.challenge"] === "string" ? req.query["hub.challenge"] : "";
    const esperado = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
    if (modo === "subscribe" && desafio && tokenConfere(token, esperado)) {
      return res.status(200).send(desafio);
    }
    return res.status(403).json({ mensagem: "Verificação do webhook recusada." });
  });

  app.post("/whatsapp/webhook", async (req, res) => {
    const segredo = process.env.WHATSAPP_APP_SECRET?.trim() || "";
    if (!segredo) return res.status(503).json({ mensagem: "WHATSAPP_APP_SECRET não configurado." });
    const assinatura = typeof req.headers["x-hub-signature-256"] === "string" ? req.headers["x-hub-signature-256"] : "";
    if (!req.rawBody || !assinaturaConfere(req.rawBody, assinatura, segredo)) {
      return res.status(403).json({ mensagem: "Assinatura do webhook inválida." });
    }

    try {
      const resultado = await receberMensagens(lerMensagensWebhook(req.body));
      res.json(resultado);
    } catch (error) {
      console.error(error);
      res.status(500).json({ mensagem: "Não foi possível guardar as mensagens." });
    }
  });

  app.get("/whatsapp/status", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;
    const [recebidas, pendentes, cadastradas] = await Promise.all([
      WhatsappMensagem.countDocuments({ status: "recebida" }),
      WhatsappMensagem.countDocuments({ status: "pendente" }),
      WhatsappMensagem.countDocuments({ status: "cadastrada" }),
    ]);
    res.json({
      tokenConfigurado: Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()),
      segredoConfigurado: Boolean(process.env.WHATSAPP_APP_SECRET?.trim()),
      verificacaoConfigurada: Boolean(process.env.WHATSAPP_VERIFY_TOKEN?.trim()),
      usuarioId: process.env.WHATSAPP_USUARIO_ID?.trim() || "",
      telefoneId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "",
      grupos: obterGrupos(),
      tecnicos: Object.keys(obterTecnicos()).length,
      modelo: modeloBedrock(),
      recebidas,
      pendentes,
      cadastradas,
    });
  });

  app.get("/whatsapp/mensagens", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;
    const status = typeof req.query.status === "string" ? req.query.status : "pendente";
    if (!["recebida", "processando", "cadastrada", "pendente", "ignorada"].includes(status)) {
      return res.status(400).json({ mensagem: "Status inválido." });
    }
    const limite = Math.min(Number(req.query.limite) || 50, 100);
    const itens = await WhatsappMensagem.find({ status }).sort({ timestamp: -1 }).limit(limite).lean();
    res.json({
      itens: itens.map((item) => ({
        id: item.id,
        wamid: item.wamid,
        grupoId: item.grupoId,
        empresa: item.empresa,
        de: item.de,
        nomePerfil: item.nomePerfil,
        tipo: item.tipo,
        texto: item.texto,
        timestamp: item.timestamp,
        status: item.status,
        motivo: item.motivo,
        relatorioId: item.relatorioId,
        fotoGuardada: Boolean(item.midia?.chave),
      })),
    });
  });

  app.post("/whatsapp/processar", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;
    const parsed = diaProcessamentoSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ mensagem: "Data inválida.", erros: z.flattenError(parsed.error).fieldErrors });
    const resultado = await processarMensagensWhatsapp({
      ate: parsed.data.ate ? new Date(parsed.data.ate) : undefined,
      limitePacotes: 5,
      grupoId: parsed.data.grupoId,
    });
    res.json(resultado);
  });

  app.post("/whatsapp/previa/segmentar", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;
    const parsed = previaSegmentarSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ mensagem: "Prévia inválida.", erros: z.flattenError(parsed.error).fieldErrors });
    }
    try {
      const desde = parsed.data.desde ? new Date(`${parsed.data.desde}T00:00:00-03:00`) : undefined;
      if (desde && Number.isNaN(desde.getTime())) {
        return res.status(400).json({ mensagem: "Data --desde inválida." });
      }
      const resultado = segmentarChatExport({
        chat: parsed.data.chat,
        empresa: parsed.data.empresa,
        desde,
      });
      res.json(resultado);
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Falha ao segmentar o chat.";
      res.status(400).json({ mensagem });
    }
  });
}
