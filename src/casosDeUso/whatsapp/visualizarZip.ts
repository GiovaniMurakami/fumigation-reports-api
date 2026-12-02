import fs from "node:fs";
import path from "node:path";
import {
  MAX_CHAT_BYTES,
  MAX_FOTO_BYTES,
  abrirZipIndexado,
  grupoIdDoZip,
  lerEntrada,
  parseChatExport,
} from "./importarZip";
import { segmentarRelatorios } from "./segmentarRelatorios";

export type OpcoesVisualizacaoZip = {
  caminhoZip: string;
  empresa: string;
  desde?: Date;
  pastaSaida: string;
  onProgresso?: (feito: number, total: number, etapa: string) => void;
};

export type PacotePreview = {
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
  fotosExtraidas: string[];
  alerta: boolean;
};

export async function gerarPreviaZip(opcoes: OpcoesVisualizacaoZip) {
  if (!fs.existsSync(opcoes.caminhoZip)) throw new Error(`ZIP não encontrado: ${opcoes.caminhoZip}`);

  const pastaSaida = path.resolve(opcoes.pastaSaida);
  const pastaFotos = path.join(pastaSaida, "fotos");
  fs.rmSync(pastaSaida, { recursive: true, force: true });
  fs.mkdirSync(pastaFotos, { recursive: true });

  const indexado = await abrirZipIndexado(opcoes.caminhoZip);
  try {
    if (!indexado.chat) throw new Error("O ZIP não contém _chat.txt.");
    const chat = (await lerEntrada(indexado.zip, indexado.chat, MAX_CHAT_BYTES)).toString("utf8");
    const mensagens = parseChatExport(chat, opcoes.desde);
    type MsgPreview = ReturnType<typeof parseChatExport>[number] & {
      grupoId: string;
      midia?: { nome?: string };
    };
    const segmentos = segmentarRelatorios(
      mensagens.map((mensagem): MsgPreview => ({
        ...mensagem,
        grupoId: "zip",
        midia: mensagem.tipo === "image" ? { nome: mensagem.anexo } : undefined,
      })),
    );

    const anexosUsados = new Set<string>();
    for (const segmento of segmentos) {
      for (const mensagem of segmento.mensagens) {
        if (mensagem.tipo === "image" && mensagem.anexo) anexosUsados.add(mensagem.anexo);
      }
    }

    const anexosLista = [...anexosUsados];
    const fotosExtraidas = new Map<string, string>();
    for (let i = 0; i < anexosLista.length; i += 1) {
      const nome = anexosLista[i];
      opcoes.onProgresso?.(i + 1, anexosLista.length, "extraindo-fotos");
      const entrada = indexado.porNome.get(nome.toLowerCase());
      if (!entrada) continue;
      try {
        const corpo = await lerEntrada(indexado.zip, entrada, MAX_FOTO_BYTES);
        const destino = path.join(pastaFotos, sanitizarNomeArquivo(nome));
        fs.writeFileSync(destino, corpo);
        fotosExtraidas.set(nome, path.posix.join("fotos", path.basename(destino)));
      } catch {
        // foto ausente ou grande demais — card mostra placeholder
      }
    }

    const pacotes: PacotePreview[] = segmentos.map((segmento, index) => {
      const primeira = segmento.mensagens[0];
      const ultima = segmento.mensagens[segmento.mensagens.length - 1];
      const anexos = segmento.mensagens
        .filter((item) => item.tipo === "image" && item.anexo)
        .map((item) => item.anexo as string);
      const tipoControle = segmento.tipoControle || "";
      const fotosExtraidasPacote = anexos
        .map((anexo) => fotosExtraidas.get(anexo) || "")
        .filter(Boolean);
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
        fotosExtraidas: fotosExtraidasPacote,
        alerta: !tipoControle || anexos.length === 0,
      };
    });

    const grupoId = grupoIdDoZip(opcoes.empresa, opcoes.caminhoZip);
    const htmlPath = path.join(pastaSaida, "index.html");
    fs.writeFileSync(htmlPath, montarHtml({
      empresa: opcoes.empresa,
      zip: opcoes.caminhoZip,
      grupoId,
      desde: opcoes.desde?.toISOString() || null,
      mensagens: mensagens.length,
      fotos: mensagens.filter((m) => m.tipo === "image").length,
      textos: mensagens.filter((m) => m.tipo === "text").length,
      pacotes,
      porTipo: contar(pacotes.map((p) => p.tipoControle || "(sem tipo)")),
      porTecnico: contar(pacotes.map((p) => p.nomePerfil || p.de)),
    }), "utf8");

    return {
      htmlPath,
      pastaSaida,
      grupoId,
      mensagens: mensagens.length,
      fotos: mensagens.filter((m) => m.tipo === "image").length,
      pacotes: pacotes.length,
      alertas: pacotes.filter((p) => p.alerta).length,
      fotosExtraidas: fotosExtraidas.size,
    };
  } finally {
    indexado.zip.close();
  }
}

function sanitizarNomeArquivo(nome: string) {
  const base = path.basename(nome).replace(/[^\w.\-()+ ]+/g, "_");
  return base.slice(0, 180) || "foto.jpg";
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

function escapar(valor: string) {
  return String(valor || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatarQuando(epoch: number) {
  return new Date(epoch * 1000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function montarHtml(dados: {
  empresa: string;
  zip: string;
  grupoId: string;
  desde: string | null;
  mensagens: number;
  fotos: number;
  textos: number;
  pacotes: PacotePreview[];
  porTipo: Array<{ nome: string; quantidade: number }>;
  porTecnico: Array<{ nome: string; quantidade: number }>;
}) {
  const tiposOpts = dados.porTipo.map((item) => `<option value="${escapar(item.nome)}">${escapar(item.nome)} (${item.quantidade})</option>`).join("");
  const tecnicosOpts = dados.porTecnico.map((item) => `<option value="${escapar(item.nome)}">${escapar(item.nome)} (${item.quantidade})</option>`).join("");
  const cards = dados.pacotes.map((pacote) => {
    const fotos = pacote.fotosExtraidas.length
      ? pacote.fotosExtraidas.map((src, i) => (
        `<button type="button" class="thumb" data-src="${escapar(src)}" title="${escapar(pacote.anexos[i] || src)}">`
        + `<img src="${escapar(src)}" alt="" loading="lazy" /></button>`
      )).join("")
      : `<p class="vazio">Sem fotos extraídas${pacote.anexos.length ? ` (${pacote.anexos.length} no ZIP)` : ""}.</p>`;
    const textos = pacote.textos.length
      ? `<ul class="textos">${pacote.textos.map((t) => `<li>${escapar(t)}</li>`).join("")}</ul>`
      : `<p class="vazio">Sem texto.</p>`;
    return `
<article class="card${pacote.alerta ? " alerta" : ""}" data-tipo="${escapar(pacote.tipoControle || "(sem tipo)")}" data-tecnico="${escapar(pacote.nomePerfil || pacote.de)}">
  <header>
    <span class="id">#${pacote.id}</span>
    <span class="badge">${escapar(pacote.tipoControle || "sem tipo")}</span>
    ${pacote.alerta ? '<span class="warn">revisar</span>' : ""}
  </header>
  <div class="meta">
    <div><strong>Técnico</strong> ${escapar(pacote.nomePerfil || pacote.de)}</div>
    <div><strong>Quando</strong> ${escapar(formatarQuando(pacote.inicio))} → ${escapar(formatarQuando(pacote.fim))}</div>
    ${pacote.clienteAncora ? `<div><strong>Cliente</strong> ${escapar(pacote.clienteAncora)}</div>` : ""}
    <div><strong>Fotos</strong> ${pacote.anexos.length}</div>
  </div>
  ${pacote.ancora ? `<blockquote>${escapar(pacote.ancora)}</blockquote>` : '<p class="vazio">Sem âncora de texto.</p>'}
  <h3>Textos</h3>
  ${textos}
  <h3>Fotos</h3>
  <div class="grid">${fotos}</div>
</article>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Prévia ZIP WhatsApp — ${escapar(dados.empresa)}</title>
<style>
  :root {
    --bg: #f3f1ec;
    --ink: #1c1a16;
    --muted: #5c574e;
    --card: #fffdf8;
    --line: #d9d2c4;
    --accent: #0f5c4c;
    --warn: #8a3b12;
    --warn-bg: #fff1e6;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font: 15px/1.45 "IBM Plex Sans", "Segoe UI", sans-serif;
    color: var(--ink);
    background:
      radial-gradient(circle at 10% 0%, #e7efe9 0, transparent 40%),
      radial-gradient(circle at 90% 10%, #f0e7d8 0, transparent 35%),
      var(--bg);
  }
  header.topo {
    position: sticky; top: 0; z-index: 5;
    backdrop-filter: blur(10px);
    background: color-mix(in srgb, var(--bg) 86%, white);
    border-bottom: 1px solid var(--line);
    padding: 1rem 1.25rem 1.1rem;
  }
  h1 { margin: 0 0 .35rem; font: 700 1.35rem/1.2 "IBM Plex Serif", Georgia, serif; }
  .sub { color: var(--muted); font-size: .92rem; word-break: break-all; }
  .stats { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .75rem; }
  .stat {
    background: var(--card); border: 1px solid var(--line);
    border-radius: 999px; padding: .25rem .7rem; font-size: .85rem;
  }
  .filtros {
    display: flex; flex-wrap: wrap; gap: .6rem; margin-top: .85rem; align-items: end;
  }
  label { display: grid; gap: .2rem; font-size: .78rem; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
  select, input[type="search"] {
    min-width: 12rem; border: 1px solid var(--line); border-radius: .45rem;
    padding: .4rem .55rem; background: white; color: var(--ink); font: inherit;
  }
  main { padding: 1rem 1.25rem 3rem; display: grid; gap: 1rem; }
  .card {
    background: var(--card); border: 1px solid var(--line); border-radius: .85rem;
    padding: 1rem 1.1rem; box-shadow: 0 1px 0 rgba(28,26,22,.04);
  }
  .card.alerta { border-color: color-mix(in srgb, var(--warn) 45%, var(--line)); background: var(--warn-bg); }
  .card.oculto { display: none; }
  .card header { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; margin-bottom: .65rem; }
  .id { font-weight: 700; color: var(--muted); }
  .badge {
    background: color-mix(in srgb, var(--accent) 12%, white);
    color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 25%, white);
    border-radius: .4rem; padding: .15rem .5rem; font-size: .82rem; font-weight: 600;
  }
  .warn {
    color: var(--warn); border: 1px solid color-mix(in srgb, var(--warn) 35%, white);
    border-radius: .4rem; padding: .15rem .45rem; font-size: .78rem; text-transform: uppercase; letter-spacing: .03em;
  }
  .meta { display: grid; gap: .25rem; margin-bottom: .7rem; color: var(--muted); font-size: .92rem; }
  .meta strong { color: var(--ink); font-weight: 600; margin-right: .35rem; }
  blockquote {
    margin: 0 0 .8rem; padding: .65rem .8rem; border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 6%, white); border-radius: 0 .5rem .5rem 0;
  }
  h3 { margin: .7rem 0 .35rem; font-size: .78rem; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
  .textos { margin: 0; padding-left: 1.1rem; }
  .textos li { margin: .2rem 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: .5rem; }
  .thumb {
    margin: 0; padding: 0; border: 1px solid var(--line); border-radius: .5rem;
    overflow: hidden; background: #eee; cursor: zoom-in; aspect-ratio: 1; display: block; width: 100%;
  }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .vazio { color: var(--muted); font-style: italic; margin: .2rem 0; }
  .chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .65rem; }
  .chip { font-size: .8rem; color: var(--muted); background: white; border: 1px dashed var(--line); border-radius: .4rem; padding: .15rem .45rem; }
  #lightbox {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(12, 14, 12, .82); z-index: 20; padding: 1rem;
  }
  #lightbox.aberto { display: flex; }
  #lightbox img { max-width: min(96vw, 1100px); max-height: 92vh; border-radius: .4rem; box-shadow: 0 12px 40px rgba(0,0,0,.45); }
  #lightbox button {
    position: absolute; top: 1rem; right: 1rem; border: 0; border-radius: .4rem;
    background: white; color: var(--ink); padding: .45rem .7rem; cursor: pointer; font: inherit;
  }
</style>
</head>
<body>
<header class="topo">
  <h1>Prévia de relatórios — ${escapar(dados.empresa)}</h1>
  <div class="sub">${escapar(dados.zip)}</div>
  <div class="sub">grupoId ${escapar(dados.grupoId)}${dados.desde ? ` · desde ${escapar(dados.desde)}` : ""}</div>
  <div class="stats">
    <span class="stat">${dados.mensagens} msgs</span>
    <span class="stat">${dados.fotos} fotos</span>
    <span class="stat">${dados.textos} textos</span>
    <span class="stat">${dados.pacotes.length} pacotes</span>
    <span class="stat">${dados.pacotes.filter((p) => p.alerta).length} alertas</span>
  </div>
  <div class="chips">
    ${dados.porTipo.slice(0, 12).map((item) => `<span class="chip">${escapar(item.nome)}: ${item.quantidade}</span>`).join("")}
  </div>
  <div class="filtros">
    <label>Técnico
      <select id="filtro-tecnico"><option value="">Todos</option>${tecnicosOpts}</select>
    </label>
    <label>Tipo
      <select id="filtro-tipo"><option value="">Todos</option>${tiposOpts}</select>
    </label>
    <label>Busca
      <input id="filtro-busca" type="search" placeholder="âncora, cliente, texto…" />
    </label>
    <label>
      <span>&nbsp;</span>
      <label style="display:flex;gap:.4rem;align-items:center;text-transform:none;letter-spacing:0;font-size:.9rem;color:var(--ink)">
        <input id="so-alertas" type="checkbox" /> só alertas
      </label>
    </label>
  </div>
</header>
<main id="lista">
${cards}
</main>
<div id="lightbox" aria-hidden="true">
  <button type="button" id="fechar-lightbox">Fechar</button>
  <img alt="Foto ampliada" />
</div>
<script>
(() => {
  const cards = [...document.querySelectorAll(".card")];
  const tecnico = document.getElementById("filtro-tecnico");
  const tipo = document.getElementById("filtro-tipo");
  const busca = document.getElementById("filtro-busca");
  const soAlertas = document.getElementById("so-alertas");
  const lightbox = document.getElementById("lightbox");
  const img = lightbox.querySelector("img");

  function aplicar() {
    const t = tecnico.value;
    const tp = tipo.value;
    const q = (busca.value || "").trim().toLowerCase();
    const alertas = soAlertas.checked;
    for (const card of cards) {
      const okT = !t || card.dataset.tecnico === t;
      const okTp = !tp || card.dataset.tipo === tp;
      const okA = !alertas || card.classList.contains("alerta");
      const okQ = !q || card.textContent.toLowerCase().includes(q);
      card.classList.toggle("oculto", !(okT && okTp && okA && okQ));
    }
  }
  for (const el of [tecnico, tipo, soAlertas]) el.addEventListener("change", aplicar);
  busca.addEventListener("input", aplicar);

  document.getElementById("lista").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".thumb");
    if (!btn) return;
    img.src = btn.dataset.src;
    lightbox.classList.add("aberto");
    lightbox.setAttribute("aria-hidden", "false");
  });
  function fechar() {
    lightbox.classList.remove("aberto");
    lightbox.setAttribute("aria-hidden", "true");
    img.removeAttribute("src");
  }
  document.getElementById("fechar-lightbox").addEventListener("click", fechar);
  lightbox.addEventListener("click", (ev) => { if (ev.target === lightbox) fechar(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fechar(); });
})();
</script>
</body>
</html>`;
}
