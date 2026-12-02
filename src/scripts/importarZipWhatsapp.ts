import path from "node:path";
import process from "node:process";
import dotenv from "dotenv";
import { conectarMongo } from "../infra/mongodb/conexao";
import { importarMensagensDoZip } from "../casosDeUso/whatsapp/importarZip";
import { processarMensagensWhatsapp } from "../casosDeUso/whatsapp/processarMensagens";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

type Args = {
  zip: string;
  empresa: string;
  desde?: string;
  processar: boolean;
  dryRun: boolean;
  limitePacotes: number;
};

function imprimirAjuda() {
  console.log(`Uso:
  npx tsx src/scripts/importarZipWhatsapp.ts <arquivo.zip> --empresa "Bio Safe Pest" [opções]

Opções:
  --empresa NOME          Empresa no Mongo (obrigatório)
  --desde YYYY-MM-DD      Filtra mensagens a partir desta data (America/Sao_Paulo)
  --processar             Após ingerir, cadastra relatórios via Bedrock
  --limite-pacotes N      Máximo de pacotes interpretados por execução (padrão: 30, máx: 50)
  --dry-run               Só analisa o ZIP; não grava Mongo/S3/Bedrock
  -h, --help              Mostra esta ajuda

Exemplos:
  npx tsx src/scripts/importarZipWhatsapp.ts "~/Downloads/WhatsApp Chat - Bio Safe Pest .zip" --empresa "Bio Safe Pest" --dry-run
  npx tsx src/scripts/importarZipWhatsapp.ts "~/Downloads/WhatsApp Chat - Bio Safe Pest .zip" --empresa "Bio Safe Pest" --processar --limite-pacotes 20
`);
}

function lerArgs(argv: string[]): Args {
  if (argv.includes("-h") || argv.includes("--help") || !argv.length) {
    imprimirAjuda();
    process.exit(argv.length ? 0 : 1);
  }

  let zip = "";
  let empresa = "";
  let desde: string | undefined;
  let processar = false;
  let dryRun = false;
  let limitePacotes = 30;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--empresa") {
      empresa = argv[++i] || "";
      continue;
    }
    if (arg === "--desde") {
      desde = argv[++i] || "";
      continue;
    }
    if (arg === "--limite-pacotes") {
      limitePacotes = Number(argv[++i] || 30);
      continue;
    }
    if (arg === "--processar") {
      processar = true;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`Flag desconhecida: ${arg}`);
    if (!zip) zip = arg;
    else throw new Error(`Argumento inesperado: ${arg}`);
  }

  if (!zip) throw new Error("Informe o caminho do ZIP.");
  if (!empresa.trim()) throw new Error("Informe --empresa.");
  if (!Number.isFinite(limitePacotes) || limitePacotes < 1 || limitePacotes > 50) {
    throw new Error("--limite-pacotes deve ser entre 1 e 50.");
  }
  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) throw new Error("--desde deve ser YYYY-MM-DD.");

  return {
    zip: path.resolve(zip.replace(/^~(?=$|\/|\\)/, process.env.HOME || "")),
    empresa: empresa.trim(),
    desde,
    processar,
    dryRun,
    limitePacotes,
  };
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  const usuarioId = process.env.WHATSAPP_USUARIO_ID?.trim() || "";
  if (!args.dryRun && !usuarioId) {
    throw new Error("WHATSAPP_USUARIO_ID é obrigatório para ingerir (configure no .env).");
  }

  const desde = args.desde ? new Date(`${args.desde}T00:00:00-03:00`) : undefined;
  if (desde && Number.isNaN(desde.getTime())) throw new Error("--desde inválido.");

  console.log(JSON.stringify({
    zip: args.zip,
    empresa: args.empresa,
    desde: args.desde || null,
    dryRun: args.dryRun,
    processar: args.processar,
  }, null, 2));

  if (!args.dryRun) await conectarMongo();

  const resultado = await importarMensagensDoZip({
    caminhoZip: args.zip,
    empresa: args.empresa,
    desde,
    usuarioId: usuarioId || "dry-run",
    dryRun: args.dryRun,
    onProgresso: (feito, total, etapa) => {
      if (feito === 1 || feito === total || feito % 100 === 0) {
        process.stdout.write(`\r[${etapa}] ${feito}/${total}`);
        if (feito === total) process.stdout.write("\n");
      }
    },
  });

  console.log(JSON.stringify({
    ingestao: {
      grupoId: resultado.grupoId,
      mensagens: resultado.mensagens,
      fotos: resultado.fotos,
      textos: resultado.textos,
      novas: resultado.novas,
      jaExistentes: resultado.jaExistentes,
      fotosEnviadas: resultado.fotosEnviadas,
      pacotesEstimados: resultado.pacotes,
      remetentes: resultado.remetentes.slice(0, 20),
      amostraPacotes: resultado.amostra.map((pacote) => ({
        tecnico: pacote.nomePerfil,
        fotos: pacote.fotos,
        textos: pacote.textos.slice(0, 3),
        inicio: new Date(pacote.inicio * 1000).toISOString(),
      })),
    },
  }, null, 2));

  if (args.dryRun || !args.processar) return;

  const processamento = await processarMensagensWhatsapp({
    ate: new Date(Date.now() + 60 * 60 * 1000),
    limitePacotes: args.limitePacotes,
    grupoId: resultado.grupoId,
  });

  console.log(JSON.stringify({ processamento }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
