import { v4 as uuid } from "uuid";
import { z } from "zod";
import { relatorioSchema } from "../../infra/api/express/schemas";
import { Empresa, Funcionario, Usuario, WhatsappMensagem } from "../../infra/mongodb/modelos";
import { lerObjeto } from "../../infra/services/s3Servico";
import { cadastrarRelatorio, ErroCadastroRelatorio, resolverEmpresaRelatorio, type PerfilCadastro } from "../relatorio/cadastrarRelatorio";
import { segmentarRelatorios } from "./segmentarRelatorios";
import {
  MOTIVO_GRUPO,
  MOTIVO_TELEFONE,
  casarOpcao,
  inicioDoDiaSaoPaulo,
  limparNomePerfil,
  obterGrupos,
  obterTecnicos,
  slugRemetente,
} from "./configuracao";
import { interpretarPacote, type ImagemPacote } from "./interpretarPacote";
import { selecionarFotosParaVisao } from "./selecionarFotosVisao";
import { guardarFotoWhatsapp, mimeDeFoto } from "./whatsappApi";

type MensagemSalva = {
  id: string;
  grupoId: string;
  empresa: string;
  de: string;
  nomePerfil: string;
  tipo: string;
  texto: string;
  timestamp: number;
  midia?: { idMeta?: string; chave?: string; nome?: string; contentType?: string; url?: string } | null;
};

type PacoteProcessavel = {
  mensagens: MensagemSalva[];
  textoAncora: string;
};

/** Últimas N fotos do pacote candidatas à visão (certificado costuma ser a última). */
const JANELA_FOTOS_VISAO = 12;
const MAX_REMETENTES_POR_RODADA = 40;

const rolesEscrita = new Set(["admin", "funcionario"]);

export async function processarMensagensWhatsapp(opcoes?: {
  ate?: Date;
  limitePacotes?: number;
  grupoId?: string;
}) {
  const ate = opcoes?.ate || inicioDoDiaSaoPaulo();
  const limitePacotes = opcoes?.limitePacotes ?? 30;
  await reclassificarConfigurados();
  await WhatsappMensagem.updateMany(
    { status: "processando", updatedAt: { $lt: new Date(Date.now() - 15 * 60 * 1000) } },
    { $set: { status: "recebida", loteId: "" } },
  );

  const filtroBase: Record<string, unknown> = {
    status: "recebida",
    grupoId: { $ne: "" },
    timestamp: { $lt: Math.floor(ate.getTime() / 1000) },
  };
  if (opcoes?.grupoId) filtroBase.grupoId = opcoes.grupoId;

  // Processa por remetente completo (sem corte global de 200 msgs partindo o pacote).
  const remetentes = await WhatsappMensagem.aggregate<{ _id: { grupoId: string; de: string }; minTs: number }>([
    { $match: filtroBase },
    { $group: { _id: { grupoId: "$grupoId", de: "$de" }, minTs: { $min: "$timestamp" } } },
    { $sort: { minTs: 1 } },
    { $limit: MAX_REMETENTES_POR_RODADA },
  ]);

  const perfil = await carregarPerfil();
  let cadastrados = 0;
  let pendentes = 0;
  let modelos = 0;
  let pacotesTotal = 0;

  for (const item of remetentes) {
    if (modelos >= limitePacotes) break;
    const filtroRemetente = {
      ...filtroBase,
      grupoId: item._id.grupoId,
      de: item._id.de,
    };
    const candidatos = await WhatsappMensagem.find(filtroRemetente).sort({ timestamp: 1 }).select({ id: 1 }).lean();
    const ids = candidatos.map((mensagem) => mensagem.id);
    if (!ids.length) continue;

    const loteId = uuid();
    await WhatsappMensagem.updateMany(
      { id: { $in: ids }, status: "recebida" },
      { $set: { status: "processando", loteId } },
    );
    const mensagens = await WhatsappMensagem.find({ loteId }).sort({ timestamp: 1 }).lean() as unknown as MensagemSalva[];
    const pacotes = segmentarRelatorios(mensagens).map((segmento) => ({
      mensagens: segmento.mensagens,
      textoAncora: segmento.ancora?.texto || "",
    }));
    pacotesTotal += pacotes.length;

    for (const pacote of pacotes) {
      const resultado = await processarPacote(pacote, perfil, modelos < limitePacotes);
      if (resultado === "pendente") pendentes += 1;
      if (resultado === "modelo") {
        modelos += 1;
        cadastrados += 1;
      }
      if (resultado === "modelo-pendente") {
        modelos += 1;
        pendentes += 1;
      }
    }
  }

  return { pacotes: pacotesTotal, cadastrados, pendentes };
}

async function processarPacote(pacote: PacoteProcessavel, perfil: PerfilCadastro | null, permitirModelo: boolean) {
  const ids = pacote.mensagens.map((mensagem) => mensagem.id);
  const empresa = pacote.mensagens[0]?.empresa || "";
  const textos = pacote.mensagens.map((mensagem) => mensagem.texto.trim()).filter(Boolean);
  if (!perfil) {
    await marcar(pacote.mensagens, "pendente", { motivo: "WHATSAPP_USUARIO_ID não aponta para um usuário ativo com permissão de escrita." });
    return "pendente" as const;
  }
  if (!empresa) {
    await marcar(pacote.mensagens, "pendente", { motivo: MOTIVO_GRUPO });
    return "pendente" as const;
  }

  const realizadoPor = await resolverTecnico(pacote.mensagens[0]);
  if (!realizadoPor) {
    await marcar(pacote.mensagens, "pendente", { motivo: MOTIVO_TELEFONE });
    return "pendente" as const;
  }
  if (!textos.length && !pacote.mensagens.some((mensagem) => mensagem.midia?.chave)) {
    await marcar(pacote.mensagens, "pendente", { motivo: "Pacote sem descrição do serviço. Áudio não é transcrito." });
    return "pendente" as const;
  }
  if (!permitirModelo) {
    await marcar(pacote.mensagens, "recebida", { motivo: "" });
    return "adiado" as const;
  }

  const fotosPendentes = pacote.mensagens.filter((mensagem) => fotoPendente(mensagem));
  for (const mensagem of fotosPendentes) {
    await tentarFoto(mensagem, perfil.id);
  }
  const atualizadas = await WhatsappMensagem.find({ id: { $in: ids } }).lean() as unknown as MensagemSalva[];
  if (atualizadas.some((mensagem) => fotoPendente(mensagem))) {
    await marcar(atualizadas, "pendente", { motivo: "Não foi possível guardar as fotos deste pacote." });
    return "pendente" as const;
  }

  const cadastro = await Empresa.findOne({ nome: empresa }).lean() as { unidades?: string[]; areasSetores?: string[] } | null;
  const fotosComChave = atualizadas.filter((mensagem) => mensagem.midia?.chave && mimeDeFoto(mensagem.midia.contentType || "image/jpeg"));
  let extracao;
  try {
    const imagens = fotosComChave.length ? await carregarImagensVisao(fotosComChave) : [];
    extracao = await interpretarPacote({
      textos,
      textoAncora: pacote.textoAncora,
      unidades: cadastro?.unidades || [],
      areas: cadastro?.areasSetores || [],
      realizadoPor,
      quantidadeFotos: fotosComChave.length,
      imagens: imagens.length ? imagens : undefined,
    });
  } catch (error) {
    const motivo = error instanceof Error ? error.message : "Falha ao interpretar o pacote.";
    await marcar(atualizadas, "pendente", { motivo: motivo.slice(0, 300) });
    return "modelo-pendente" as const;
  }

  if (!extracao.completo) {
    await marcar(atualizadas, "pendente", { motivo: extracao.motivo || "Informação incompleta." });
    return "modelo-pendente" as const;
  }

  const fotos = atualizadas.flatMap((mensagem) => {
    if (!mensagem.midia?.chave || !mensagem.midia.url || !mimeDeFoto(mensagem.midia.contentType || "")) return [];
    return [{
      url: mensagem.midia.url,
      chave: mensagem.midia.chave,
      nome: mensagem.midia.nome || "foto.jpg",
      contentType: mimeDeFoto(mensagem.midia.contentType || ""),
    }];
  });
  const payload = relatorioSchema.safeParse({
    empresa,
    tipoControle: extracao.tipoControle,
    unidadeCliente: extracao.unidadeCliente,
    areaSetor: extracao.areaSetor,
    cliente: extracao.cliente,
    produto: extracao.produto,
    quantidade: extracao.quantidade,
    placaVeiculo: extracao.placaVeiculo,
    realizadoPor,
    dataTratamento: new Date(pacote.mensagens[0].timestamp * 1000).toISOString(),
    formularioTitulo: "Registro de controle de pragas",
    dados: {
      ...extracao.dados,
      origem: pacote.mensagens[0].grupoId.startsWith("zip:") ? "whatsapp-zip" : "whatsapp",
      grupoId: pacote.mensagens[0].grupoId,
      textoOriginal: textos.join("\n").slice(0, 4000),
    },
    fotos,
  });
  if (!payload.success) {
    await marcar(atualizadas, "pendente", { motivo: "Os dados extraídos não passaram na validação do relatório." });
    return "modelo-pendente" as const;
  }
  if (resolverEmpresaRelatorio(perfil, empresa) !== empresa) {
    await marcar(atualizadas, "pendente", { motivo: "O usuário do WhatsApp não pode gravar relatório nesta empresa." });
    return "modelo-pendente" as const;
  }

  try {
    const relatorio = await cadastrarRelatorio(perfil, payload.data);
    await marcar(atualizadas, "cadastrada", { motivo: "", relatorioId: relatorio.get("id") });
    return "modelo" as const;
  } catch (error) {
    const motivo = error instanceof ErroCadastroRelatorio ? error.message : "Falha ao gravar o relatório.";
    await marcar(atualizadas, "pendente", { motivo });
    return "modelo-pendente" as const;
  }
}

function fotoPendente(mensagem: MensagemSalva) {
  if (mensagem.tipo !== "image" || mensagem.midia?.chave) return false;
  if (mensagem.midia?.idMeta) return Boolean(mimeDeFoto(mensagem.midia.contentType || "image/jpeg"));
  return false;
}

async function carregarPerfil(): Promise<PerfilCadastro | null> {
  const usuarioId = process.env.WHATSAPP_USUARIO_ID?.trim();
  if (!usuarioId) return null;
  const usuario = await Usuario.findOne({ id: usuarioId }).lean() as { id: string; role?: string; status?: string; empresa?: string; empresas?: string[] } | null;
  if (!usuario || usuario.status !== "ativo" || !rolesEscrita.has(usuario.role || "")) return null;
  const empresas = [...new Set([...(usuario.empresas || []), usuario.empresa || ""].map((empresa) => empresa.trim()).filter(Boolean))];
  return { id: usuario.id, role: usuario.role || "", empresas };
}

async function resolverTecnico(mensagem: MensagemSalva) {
  const tecnicos = obterTecnicos();
  const funcionarios = await Funcionario.find({ ativo: true }).select({ nome: 1 }).lean() as unknown as Array<{ nome: string }>;
  const nomes = funcionarios.map((funcionario) => funcionario.nome);

  const peloTelefone = tecnicos[mensagem.de] || "";
  if (peloTelefone) return nomes.length ? casarOpcao(peloTelefone, nomes) || peloTelefone : peloTelefone;

  const peloAliasNome = casarTecnicoPorNome(mensagem.nomePerfil || mensagem.de, tecnicos);
  if (peloAliasNome) return nomes.length ? casarOpcao(peloAliasNome, nomes) || peloAliasNome : peloAliasNome;

  const peloCadastro = casarOpcao(limparNomePerfil(mensagem.nomePerfil || ""), nomes)
    || casarNomeFlexivel(mensagem.nomePerfil || "", nomes);
  return peloCadastro;
}

function casarTecnicoPorNome(nome: string, tecnicos: Record<string, string>) {
  const alvo = slugRemetente(nome);
  for (const [chave, valor] of Object.entries(tecnicos)) {
    if (/^\d+$/.test(chave)) continue;
    if (slugRemetente(chave) === alvo || slugRemetente(valor) === alvo) return valor;
  }
  return "";
}

function casarNomeFlexivel(nome: string, opcoes: string[]) {
  const alvo = slugRemetente(nome);
  if (!alvo) return "";
  const exato = opcoes.find((opcao) => slugRemetente(opcao) === alvo);
  if (exato) return exato;
  const parcial = opcoes.find((opcao) => {
    const slug = slugRemetente(opcao);
    return slug.includes(alvo) || alvo.includes(slug);
  });
  return parcial || "";
}

async function carregarImagensVisao(mensagens: MensagemSalva[]): Promise<ImagemPacote[]> {
  // Janela nas últimas N *imagens* (não mensagens), para não perder o certificado em pacotes longos.
  const janela = mensagens.slice(Math.max(0, mensagens.length - JANELA_FOTOS_VISAO));
  const candidatos: Array<{ index: number; bytes: Uint8Array; format: ImagemPacote["format"] }> = [];

  for (let i = 0; i < janela.length; i += 1) {
    const mensagem = janela[i];
    const chave = mensagem.midia?.chave;
    if (!chave) continue;
    try {
      const objeto = await lerObjeto(chave);
      if (!objeto?.bytes.length) continue;
      const format = formatoImagem(mensagem.midia?.contentType || objeto.contentType || "image/jpeg");
      if (!format) continue;
      if (objeto.bytes.length > 4.5 * 1024 * 1024) continue;
      candidatos.push({ index: i, bytes: objeto.bytes, format });
    } catch (error) {
      console.error("Falha ao ler foto para visão", chave, error instanceof Error ? error.message : error);
    }
  }

  return selecionarFotosParaVisao(candidatos, 4).map(({ bytes, format }) => ({ bytes, format }));
}

function formatoImagem(contentType: string): ImagemPacote["format"] | "" {
  const mime = mimeDeFoto(contentType);
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/jpeg") return "jpeg";
  return "";
}

async function tentarFoto(mensagem: MensagemSalva, usuarioId: string) {
  if (!mensagem.midia?.idMeta) return;
  try {
    const gravada = await guardarFotoWhatsapp({
      midiaId: mensagem.midia.idMeta,
      mime: mensagem.midia.contentType || "image/jpeg",
      usuarioId,
      timestamp: mensagem.timestamp,
    });
    if (!gravada) return;
    await WhatsappMensagem.updateOne(
      { id: mensagem.id },
      { $set: { "midia.chave": gravada.chave, "midia.url": gravada.url, "midia.nome": gravada.chave.split("/").pop() || "" } },
    );
  } catch (error) {
    console.error("Falha ao recuperar foto do WhatsApp", mensagem.id, error instanceof Error ? error.message : error);
  }
}

async function marcar(pacote: Array<{ id: string }>, status: string, extra: Record<string, unknown>) {
  await WhatsappMensagem.updateMany({ id: { $in: pacote.map((mensagem) => mensagem.id) } }, { $set: { status, loteId: "", ...extra } });
}

async function reclassificarConfigurados() {
  const grupos = obterGrupos();
  for (const [grupoId, empresa] of Object.entries(grupos)) {
    await WhatsappMensagem.updateMany(
      { status: "pendente", motivo: MOTIVO_GRUPO, grupoId },
      { $set: { status: "recebida", motivo: "", empresa } },
    );
  }

  const telefones = Object.keys(obterTecnicos());
  if (!telefones.length) return;
  await WhatsappMensagem.updateMany(
    { status: "pendente", motivo: MOTIVO_TELEFONE, de: { $in: telefones } },
    { $set: { status: "recebida", motivo: "" } },
  );
}

export const diaProcessamentoSchema = z.object({
  ate: z.iso.datetime().optional(),
  grupoId: z.string().trim().optional(),
});
