import { execFile } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { gerarPreviaZip } from "../casosDeUso/whatsapp/visualizarZip";

const execFileAsync = promisify(execFile);

type Args = {
  zip: string;
  empresa: string;
  desde?: string;
  out: string;
  abrir: boolean;
};

function imprimirAjuda() {
  console.log(`Uso:
  npx tsx src/scripts/visualizarZipWhatsapp.ts <arquivo.zip> --empresa "Bio Safe Pest" [opções]

Opções:
  --empresa NOME     Empresa (rótulo da prévia / grupoId)
  --desde YYYY-MM-DD Filtra mensagens a partir desta data (America/Sao_Paulo)
  --out PASTA        Pasta de saída (padrão: .tmp/whatsapp-preview)
  --no-abrir         Não abre o HTML no navegador
  -h, --help         Mostra esta ajuda

Exemplo:
  npm run whatsapp:preview -- "~/Downloads/WhatsApp Chat - Bio Safe Pest .zip" --empresa "Bio Safe Pest" --desde 2025-10-24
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
  let out = path.resolve(process.cwd(), ".tmp/whatsapp-preview");
  let abrir = true;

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
    if (arg === "--out") {
      out = path.resolve(argv[++i] || out);
      continue;
    }
    if (arg === "--no-abrir") {
      abrir = false;
      continue;
    }
    if (arg === "--abrir") {
      abrir = true;
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`Flag desconhecida: ${arg}`);
    if (!zip) zip = arg;
    else throw new Error(`Argumento inesperado: ${arg}`);
  }

  if (!zip) throw new Error("Informe o caminho do ZIP.");
  if (!empresa.trim()) throw new Error("Informe --empresa.");
  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) throw new Error("--desde deve ser YYYY-MM-DD.");

  return {
    zip: path.resolve(zip.replace(/^~(?=$|\/|\\)/, process.env.HOME || "")),
    empresa: empresa.trim(),
    desde,
    out,
    abrir,
  };
}

async function abrirHtml(caminho: string) {
  if (process.platform === "darwin") {
    await execFileAsync("open", [caminho]);
    return;
  }
  if (process.platform === "win32") {
    await execFileAsync("cmd", ["/c", "start", "", caminho]);
    return;
  }
  await execFileAsync("xdg-open", [caminho]);
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  const desde = args.desde ? new Date(`${args.desde}T00:00:00-03:00`) : undefined;
  if (desde && Number.isNaN(desde.getTime())) throw new Error("--desde inválido.");

  console.log(JSON.stringify({
    zip: args.zip,
    empresa: args.empresa,
    desde: args.desde || null,
    out: args.out,
  }, null, 2));

  const resultado = await gerarPreviaZip({
    caminhoZip: args.zip,
    empresa: args.empresa,
    desde,
    pastaSaida: args.out,
    onProgresso: (feito, total, etapa) => {
      if (feito === 1 || feito === total || feito % 50 === 0) {
        process.stdout.write(`\r[${etapa}] ${feito}/${total}`);
        if (feito === total) process.stdout.write("\n");
      }
    },
  });

  console.log(JSON.stringify({
    previa: {
      html: resultado.htmlPath,
      pacotes: resultado.pacotes,
      mensagens: resultado.mensagens,
      fotos: resultado.fotos,
      fotosExtraidas: resultado.fotosExtraidas,
      alertas: resultado.alertas,
      grupoId: resultado.grupoId,
    },
  }, null, 2));

  if (args.abrir) {
    await abrirHtml(resultado.htmlPath);
    console.log("HTML aberto no navegador.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
