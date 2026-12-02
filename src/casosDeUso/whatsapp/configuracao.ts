export const TIPOS_CONTROLE = [
  "Captura de pombos",
  "Retirada de ninhos",
  "Isca roedores - Ratol / GS",
  "Armadilhas luminósas",
  "Arm. Feromônio - Coleopterus",
  "Arm. Feromônio - Lepidópteros",
  "Pulverização Manual",
  "Aplicação de Mata-mato",
  "Fumigação",
  "Carregamento",
  "Termonebulização",
  "Limpeza de armazém",
  "Serviços de manutenção",
  "Serviços Gerais",
];

const ALIAS_TIPO: Record<string, string> = {
  "arm. feromônio - epdópterus": "Arm. Feromônio - Lepidópteros",
  "pulverização mecanizada": "Aplicação de Mata-mato",
  "pulverizacao mecanizada": "Aplicação de Mata-mato",
  "mata-mato": "Aplicação de Mata-mato",
  "mata mato": "Aplicação de Mata-mato",
  "pulverização": "Pulverização Manual",
  "pulverizacao": "Pulverização Manual",
  "termo nebulização": "Termonebulização",
  "termo nebulizacao": "Termonebulização",
  "termonebulização": "Termonebulização",
  "termonebulizacao": "Termonebulização",
};

/**
 * Infere o tipo pelo que foi feito, não só pelo nome do relatório.
 * Ex.: "troca de luminária" → Serviços de manutenção; "lavagem de teia" → Limpeza.
 */
export function inferirTipoControleDeTexto(texto: string) {
  const t = texto.toLocaleLowerCase("pt-BR");
  if (!t.trim()) return "";

  // Carregamento: inspeção/expurgo de caminhão (inspecionado / inspecionando)
  if (
    /carregament\w*.{0,40}inspecion/i.test(t)
    || /inspecion\w*.{0,40}expurg/i.test(t)
    || /expurg\w*.{0,40}inspecion/i.test(t)
    || /carregament\w*.{0,40}expurg/i.test(t)
  ) {
    return "Carregamento";
  }

  // Aeração / liberação de veículo após expurgo
  if (/aera[cç][aã]o/.test(t) || (/libera[cç][aã]o/.test(t) && /ve[ií]culo|caminh[aã]o|cacamba|caçamba/.test(t))) {
    return "Carregamento";
  }

  if (/mata[\s-]?mato/.test(t)) return "Aplicação de Mata-mato";
  if (/pulveriza/.test(t)) return "Pulverização Manual";
  if (/termo\s*nebul|termonebul|nebuliza/.test(t)) return "Termonebulização";

  // Limpeza por descrição da atividade
  if (
    /limpeza/.test(t)
    || /\blavagem\b/.test(t)
    || /teia\s*d[ae]\s*aranha|tirando teia|varrid/.test(t)
    || /organiza[cç][aã]o.{0,40}(sala|varr)/.test(t)
    || /organizada e varrida/.test(t)
  ) {
    return "Limpeza de armazém";
  }

  // Manutenção por descrição (sem precisar da palavra "manutenção")
  if (
    /manuten/.test(t)
    || /troca\s+d[aeo]?\s*(lumin[aá]ria|iluminaria|tromba|flex|mangueira|vidro|port[aã]o|cabo)/.test(t)
    || /trocas?\s+te\s+iluminaria|troca\s+d\s+lumin/.test(t)
    || /instala[cç][aã]o\s+d[aeo]?\s*(lumin|tromba|vidro|port[aã]o)/.test(t)
    || /coloca[cç][aã]o\s+d[aeo]?\s*lumin/.test(t)
    || /medi[cç][aã]o\s+d[aeo]?\s*poste/.test(t)
    || /\bsolda\b|\breparo\b/.test(t)
    || /servi[cç]o\s+d[aeo]?\s*(solda|lumin)/.test(t)
  ) {
    return "Serviços de manutenção";
  }

  if (/roedor|ratol|\bisca\b/.test(t)) return "Isca roedores - Ratol / GS";
  if (/armadilha\s+luminos/.test(t) || (/luminos/.test(t) && !/lumin[aá]ria|iluminaria|poste/.test(t))) {
    return "Armadilhas luminósas";
  }
  if (/\bpomb/.test(t)) return "Captura de pombos";
  if (/\bninhos?\b|\bfilhotes?\b|\bovos?\b/.test(t) && !/juninho/.test(t)) return "Retirada de ninhos";
  if (/fumiga|fosfina|\bph3\b/.test(t)) return "Fumigação";

  return casarTipo(texto);
}

export const MODELO_PADRAO = "us.amazon.nova-lite-v1:0";
export const INTERVALO_PACOTE_SEGUNDOS = 45 * 60;
export const MOTIVO_GRUPO = "Grupo sem empresa. Associe este grupoId em WHATSAPP_GRUPOS.";
export const MOTIVO_TELEFONE = "Telefone sem técnico associado. Inclua o número em WHATSAPP_TECNICOS.";

export function lerMapa(nome: string) {
  const bruto = process.env[nome]?.trim();
  if (!bruto) return {} as Record<string, string>;
  try {
    const valor = JSON.parse(bruto) as unknown;
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};
    return Object.fromEntries(
      Object.entries(valor).filter((entrada): entrada is [string, string] => (
        entrada[0].trim() !== "" && typeof entrada[1] === "string" && entrada[1].trim() !== ""
      )),
    );
  } catch {
    return {};
  }
}

export function obterGrupos() {
  return lerMapa("WHATSAPP_GRUPOS");
}

export function obterTecnicos() {
  return Object.fromEntries(
    Object.entries(lerMapa("WHATSAPP_TECNICOS")).map(([telefone, nome]) => [somenteDigitos(telefone), nome.trim()]),
  );
}

export function somenteDigitos(valor: string) {
  return valor.replace(/\D/g, "");
}

export function limparNomePerfil(valor: string) {
  return valor.replace(/^~\s*/u, "").replace(/\s+/g, " ").trim().slice(0, 120);
}

export function slugRemetente(valor: string) {
  const base = limparNomePerfil(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return (base || "desconhecido").slice(0, 80);
}

export function casarOpcao(valor: string, opcoes: string[]) {
  const alvo = valor.trim().toLocaleLowerCase("pt-BR");
  if (!alvo) return "";
  return opcoes.find((opcao) => opcao.trim().toLocaleLowerCase("pt-BR") === alvo) || "";
}

export function casarTipo(valor: string) {
  return casarOpcao(valor, TIPOS_CONTROLE) || ALIAS_TIPO[valor.trim().toLocaleLowerCase("pt-BR")] || "";
}

export function inicioDoDiaSaoPaulo(base = new Date()) {
  const data = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
  return new Date(`${data}T00:00:00-03:00`);
}

export function diaIsoSaoPaulo(base: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

export function modeloBedrock() {
  return process.env.BEDROCK_MODEL_ID?.trim() || MODELO_PADRAO;
}

export function regiaoBedrock() {
  return process.env.BEDROCK_REGION?.trim() || process.env.AWS_REGION || "us-east-1";
}
