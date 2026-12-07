import type { EmpresaDoc, RelatorioDoc } from "../../infra/dynamodb/tipos";
import { enviarEmail } from "../../infra/services/sesServico";
import { normalizarTipoControlePasta } from "./pastasRelatorios";

export function destinatariosPorTipo(
  notificacoesEmail: Record<string, string[]> | undefined,
  tipoControle: string | undefined,
) {
  if (!notificacoesEmail) return [];
  const tipo = normalizarTipoControlePasta(tipoControle);
  const direto = notificacoesEmail[tipo] || notificacoesEmail[String(tipoControle || "").trim()] || [];
  return [...new Set(direto.map(email => email.trim().toLowerCase()).filter(Boolean))];
}

export function empresaPorNome(empresas: EmpresaDoc[], nome: string) {
  const alvo = nome.trim().toLowerCase();
  return empresas.find(empresa => empresa.nome.trim().toLowerCase() === alvo) || null;
}

function formatarData(value: string | Date | null | undefined) {
  if (!value) return "—";
  const data = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(data.getTime())) return String(value);
  return data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function montarConteudoEmailRelatorio(relatorio: RelatorioDoc) {
  const base = (process.env.PUBLIC_APP_URL || "").replace(/\/$/, "");
  const link = base ? `${base}/` : "";
  const tipo = normalizarTipoControlePasta(relatorio.tipoControle);
  const os = relatorio.numeroOs || relatorio.id;
  const assunto = `Novo relatório ${tipo} — OS ${os}`;

  const linhas = [
    `Empresa: ${relatorio.empresa || "—"}`,
    `Tipo: ${tipo}`,
    `OS: ${os}`,
    `Unidade: ${relatorio.unidadeCliente || "—"}`,
    `Área/setor: ${relatorio.areaSetor || "—"}`,
    `Data do tratamento: ${formatarData(relatorio.dataTratamento)}`,
    `Realizado por: ${relatorio.realizadoPor || "—"}`,
  ];

  const texto = [
    "Um novo relatório foi registrado.",
    "",
    ...linhas,
    link ? `\nAcesse: ${link}` : "",
  ].filter(Boolean).join("\n");

  const html = `
    <p>Um novo relatório foi registrado.</p>
    <ul>
      ${linhas.map(linha => `<li>${linha}</li>`).join("")}
    </ul>
    ${link ? `<p><a href="${link}">Abrir painel de relatórios</a></p>` : ""}
  `.trim();

  return { assunto, html, texto };
}

export async function notificarCriacaoRelatorio(
  relatorio: RelatorioDoc,
  empresas: EmpresaDoc[],
) {
  const empresa = empresaPorNome(empresas, relatorio.empresa || "");
  const para = destinatariosPorTipo(empresa?.notificacoesEmail, relatorio.tipoControle);
  if (!para.length) return { enviado: false as const, motivo: "sem destinatários" };

  const conteudo = montarConteudoEmailRelatorio(relatorio);
  return enviarEmail({ para, ...conteudo });
}
