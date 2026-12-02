import { BedrockRuntimeClient, ConverseCommand, type ConverseCommandOutput, type ContentBlock } from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import { TIPOS_CONTROLE, casarOpcao, casarTipo, inferirTipoControleDeTexto, modeloBedrock, regiaoBedrock } from "./configuracao";

const extracaoSchema = z.object({
  completo: z.boolean(),
  motivo: z.string().optional().default(""),
  tipoControle: z.string().optional().default(""),
  unidadeCliente: z.string().optional().default(""),
  areaSetor: z.string().optional().default(""),
  cliente: z.string().optional().default(""),
  produto: z.string().optional().default(""),
  quantidade: z.string().optional().default(""),
  placaVeiculo: z.string().optional().default(""),
  dados: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().default({}),
});

export type ExtracaoServico = {
  completo: boolean;
  motivo: string;
  tipoControle: string;
  unidadeCliente: string;
  areaSetor: string;
  cliente: string;
  produto: string;
  quantidade: string;
  placaVeiculo: string;
  dados: Record<string, string>;
};

export type ImagemPacote = {
  bytes: Uint8Array;
  format: "jpeg" | "png" | "webp";
};

let clienteBedrock: BedrockRuntimeClient | null = null;

const obterCliente = () => clienteBedrock ??= new BedrockRuntimeClient({
  region: regiaoBedrock(),
  maxAttempts: 3,
  retryMode: "adaptive",
});

export function modeloVisaoBedrock() {
  return process.env.BEDROCK_VISION_MODEL_ID?.trim() || modeloBedrock();
}

export async function interpretarPacote(entrada: {
  textos: string[];
  textoAncora?: string;
  unidades: string[];
  areas: string[];
  realizadoPor: string;
  quantidadeFotos: number;
  imagens?: ImagemPacote[];
}) {
  const comVisao = Boolean(entrada.imagens?.length);
  const modelId = comVisao ? modeloVisaoBedrock() : modeloBedrock();
  const content: ContentBlock[] = [{ text: montarPedido(entrada, comVisao) }];
  for (const imagem of (entrada.imagens || []).slice(0, 4)) {
    content.push({
      image: {
        format: imagem.format,
        source: { bytes: imagem.bytes },
      },
    });
  }

  const resposta = await obterCliente().send(new ConverseCommand({
    modelId,
    system: [{
      text: comVisao
        ? "Você extrai um único serviço de controle de pragas. A fonte principal é a foto do formulário impresso 'CERTIFICADO DE EXECUÇÃO DE SERVIÇO' (BioSafePest). Leia os campos manuscritos e impressos desse certificado. Só use o que estiver legível. Não invente dados. Use a ferramenta extrair_servico."
        : "Você extrai um único serviço de controle de pragas. Não invente dados que não estejam nas mensagens. Use a ferramenta extrair_servico.",
    }],
    messages: [{ role: "user", content }],
    inferenceConfig: { maxTokens: 700, temperature: 0 },
    toolConfig: {
      tools: [{
        toolSpec: {
          name: "extrair_servico",
          description: "Preenche o cabeçalho de um relatório de controle de pragas a partir do texto do técnico.",
          inputSchema: {
            json: {
              type: "object",
              properties: {
                completo: { type: "boolean", description: "Verdadeiro só quando há um único tipo de controle e a unidade está identificada." },
                motivo: { type: "string", description: "Por que o pacote ficou incompleto. Vazio quando completo." },
                tipoControle: { type: "string" },
                unidadeCliente: { type: "string" },
                areaSetor: { type: "string" },
                cliente: { type: "string" },
                produto: { type: "string" },
                quantidade: { type: "string" },
                placaVeiculo: { type: "string" },
                dados: { type: "object", description: "Quantidades, pontos e observações com chaves curtas.", additionalProperties: { type: "string" } },
              },
              required: ["completo", "tipoControle", "unidadeCliente"],
            },
          },
        },
      }],
      toolChoice: { tool: { name: "extrair_servico" } },
    },
  }));

  const bruto = lerExtracao(resposta);
  if (bruto && typeof bruto === "object" && "dados" in bruto && bruto.dados == null) {
    delete (bruto as { dados?: unknown }).dados;
  }
  const parsed = extracaoSchema.safeParse(bruto);
  if (!parsed.success) throw new Error("O modelo devolveu um serviço fora do formato esperado.");
  return normalizarExtracao(parsed.data, entrada.unidades, entrada.areas, {
    textos: entrada.textos.join("\n"),
    textoAncora: entrada.textoAncora || "",
    comVisao,
  });
}

function montarPedido(
  entrada: { textos: string[]; unidades: string[]; areas: string[]; realizadoPor: string; quantidadeFotos: number },
  comVisao: boolean,
) {
  return [
    `Tipos de controle aceitos: ${TIPOS_CONTROLE.join(" | ")}`,
    `Unidades aceitas: ${entrada.unidades.join(" | ") || "(qualquer texto curto que esteja na mensagem ou no certificado)"}`,
    `Áreas aceitas: ${entrada.areas.join(" | ") || "(opcional)"}`,
    `Técnico já identificado: ${entrada.realizadoPor}`,
    `Fotos de evidência já guardadas: ${entrada.quantidadeFotos}.`,
    "Regras de tipoControle (refleta o que foi feito, mesmo sem o nome do relatório):",
    "- Carregamento: '<empresa>, carregamento inspecionado/inspecionando e expurgado', aeração/liberação de veículo. Cliente da mensagem → cliente/unidadeCliente.",
    "- Pulverização Manual: 'Pulverização ...' (ex.: 'Pulverização edf 53 carregamento de glucose' — aqui carregamento é o local, NÃO o tipo).",
    "- Aplicação de Mata-mato: mata-mato / mata mato.",
    "- Limpeza de armazém: limpeza, lavagem, teia de aranha, varrer/organização de sala.",
    "- Serviços de manutenção: troca/instalação de luminária, tromba, flexível, mangueira, vidro, portão; solda; reparo — mesmo sem a palavra manutenção.",
    "- Termonebulização, roedores, armadilhas: conforme a atividade descrita.",
    comVisao
      ? [
        "A primeira imagem tende a ser o CERTIFICADO DE EXECUÇÃO DE SERVIÇO. Priorize-o.",
        "Do certificado, mapeie quando legível:",
        "- Cliente / unidade → unidadeCliente (e cliente se houver cliente de carregamento distinto)",
        "- Descrição dos Serviços / tipo de aplicação → tipoControle (Pulverização Manual, Carregamento, etc.)",
        "- Placa Veículo → placaVeiculo",
        "- Quantidade → quantidade",
        "- Produto, Lote, Volume Ap. Calda, Praga Alvo, Nº Certificado, Data do Serviço, Horário → dados com chaves curtas",
        "Fotos de caminhão/aplicação são só evidência; não invente campos a partir delas se o certificado não tiver.",
      ].join("\n")
      : "Não descreva a imagem.",
    "Se houver mais de um tipo de controle, marque completo como false.",
    "Mensagens do técnico (complemento; o certificado manda quando houver conflito):",
    entrada.textos.join("\n").slice(0, 8000) || "(sem texto; use o certificado)",
  ].join("\n");
}

function lerExtracao(resposta: ConverseCommandOutput) {
  const blocos = resposta.output?.message?.content || [];
  const ferramenta = blocos.find((bloco) => bloco.toolUse?.name === "extrair_servico")?.toolUse?.input;
  if (ferramenta) return ferramenta;
  const texto = blocos.map((bloco) => bloco.text || "").join("\n");
  const inicio = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (inicio < 0 || fim < inicio) throw new Error("O modelo não devolveu o serviço.");
  return JSON.parse(texto.slice(inicio, fim + 1)) as unknown;
}

/** Tipos inequívocos no texto âncora — podem vencer o certificado. */
const TIPOS_FORTES = new Set([
  "Carregamento",
  "Pulverização Manual",
  "Aplicação de Mata-mato",
]);

export function escolherTipoControle(opcoes: {
  textoAncora: string;
  textosPacote?: string;
  tipoModelo: string;
  comVisao: boolean;
}) {
  const tipoPeloTexto = inferirTipoControleDeTexto(opcoes.textoAncora)
    || (!opcoes.comVisao ? inferirTipoControleDeTexto(opcoes.textosPacote || "") : "");
  const tipoModelo = casarTipo(opcoes.tipoModelo);

  // Com visão: certificado manda, salvo âncora com tipo forte e claro.
  if (opcoes.comVisao) {
    if (tipoPeloTexto && TIPOS_FORTES.has(tipoPeloTexto)) return tipoPeloTexto;
    return tipoModelo || tipoPeloTexto;
  }
  return tipoPeloTexto || tipoModelo;
}

function normalizarExtracao(
  extraido: z.infer<typeof extracaoSchema>,
  unidades: string[],
  areas: string[],
  contexto: { textos: string; textoAncora: string; comVisao: boolean },
): ExtracaoServico {
  const tipoControle = escolherTipoControle({
    textoAncora: contexto.textoAncora,
    textosPacote: contexto.textos,
    tipoModelo: extraido.tipoControle,
    comVisao: contexto.comVisao,
  });
  const unidadeCliente = unidades.length ? casarOpcao(extraido.unidadeCliente, unidades) : extraido.unidadeCliente.trim().slice(0, 120);
  const areaInformada = extraido.areaSetor.trim();
  const areaSetor = !areaInformada ? "" : areas.length ? casarOpcao(areaInformada, areas) : areaInformada.slice(0, 180);
  const motivos: string[] = [];
  if (!extraido.completo) motivos.push(extraido.motivo.trim() || "Informação incompleta.");
  if (!tipoControle) motivos.push("Tipo de controle não reconhecido.");
  if (unidades.length && !unidadeCliente) motivos.push("Unidade não reconhecida.");
  if (areaInformada && areas.length && !areaSetor) motivos.push("Área/setor não reconhecido.");

  const dados = Object.fromEntries(
    Object.entries(extraido.dados).slice(0, 30).map(([chave, valor]) => [chave.slice(0, 80), String(valor).slice(0, 300)]),
  );

  return {
    completo: motivos.length === 0,
    motivo: motivos.join(" "),
    tipoControle,
    unidadeCliente,
    areaSetor,
    cliente: extraido.cliente.trim().slice(0, 160),
    produto: extraido.produto.trim().slice(0, 120),
    quantidade: extraido.quantidade.trim().slice(0, 80),
    placaVeiculo: extraido.placaVeiculo.trim().slice(0, 20),
    dados,
  };
}
