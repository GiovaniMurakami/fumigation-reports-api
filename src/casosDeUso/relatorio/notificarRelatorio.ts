import type { EmpresaDoc, RelatorioDoc } from "../../infra/dynamodb/tipos";
import { putRelatorio } from "../../infra/dynamodb/repositorio";
import { enviarEmail } from "../../infra/services/sesServico";
import {
  obterOuCriarCompartilhamento,
  urlPublicaCompartilhamento,
} from "./compartilharRelatorio";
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

function escaparHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function linhaDetalhe(rotulo: string, valor: string) {
  return `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #e4eee7;width:38%;font-size:13px;font-weight:600;color:#5f7468;vertical-align:top;">
        ${escaparHtml(rotulo)}
      </td>
      <td style="padding:10px 0;border-bottom:1px solid #e4eee7;font-size:14px;font-weight:650;color:#142019;vertical-align:top;">
        ${escaparHtml(valor)}
      </td>
    </tr>
  `.trim();
}

export function montarConteudoEmailRelatorio(
  relatorio: RelatorioDoc,
  linkCompartilhavel = "",
) {
  const link = String(linkCompartilhavel || "").trim();
  const tipo = normalizarTipoControlePasta(relatorio.tipoControle);
  const os = String(relatorio.numeroOs || relatorio.id || "—");
  const empresa = String(relatorio.empresa || "—");
  const unidade = String(relatorio.unidadeCliente || "—");
  const area = String(relatorio.areaSetor || "—");
  const dataTratamento = formatarData(relatorio.dataTratamento);
  const realizadoPor = String(relatorio.realizadoPor || "—");
  const assunto = `Novo relatório ${tipo} — OS ${os}`;

  const detalhes: Array<[string, string]> = [
    ["Empresa", empresa],
    ["Tipo", tipo],
    ["OS", os],
    ["Unidade", unidade],
    ["Área/setor", area],
    ["Data do tratamento", dataTratamento],
    ["Realizado por", realizadoPor],
  ];

  const texto = [
    "Um novo relatório foi registrado.",
    "",
    ...detalhes.map(([rotulo, valor]) => `${rotulo}: ${valor}`),
    link ? `\nAcesse o relatório: ${link}` : "",
  ].filter(Boolean).join("\n");

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#eef3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#142019;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef3ef;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce8df;box-shadow:0 10px 28px rgba(20,49,33,.08);">
          <tr>
            <td style="background:linear-gradient(145deg,#0a3d22,#156332 62%,#197543);padding:22px 26px;">
              <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;font-weight:700;color:rgba(255,255,255,.72);">Bio Safe Pest</div>
              <div style="margin-top:8px;font-size:22px;line-height:1.25;font-weight:750;color:#ffffff;letter-spacing:-0.02em;">Novo relatório registrado</div>
              <div style="margin-top:8px;display:inline-block;background:rgba(168,214,58,.22);border:1px solid rgba(198,232,106,.45);color:#eaf7c4;font-size:12px;font-weight:700;border-radius:999px;padding:5px 11px;">
                ${escaparHtml(tipo)} · OS ${escaparHtml(os)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px 8px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#3d5247;">
                Um novo relatório foi cadastrado no painel. Confira os principais dados abaixo.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
                ${detalhes.map(([rotulo, valor]) => linhaDetalhe(rotulo, valor)).join("")}
              </table>
            </td>
          </tr>
          ${link ? `
          <tr>
            <td style="padding:18px 26px 28px;">
              <a href="${escaparHtml(link)}" style="display:inline-block;background:#156332;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:12px;padding:13px 18px;box-shadow:0 1px 2px rgba(5,55,25,.18);">
                Abrir relatório
              </a>
            </td>
          </tr>` : ""}
          <tr>
            <td style="padding:14px 26px 20px;background:#f6faf7;border-top:1px solid #e4eee7;font-size:12px;line-height:1.5;color:#6b7c72;">
              Mensagem automática do sistema de relatórios. Não responda este e-mail.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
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

  const { token, compartilhamento, criado } = obterOuCriarCompartilhamento(relatorio);
  if (criado) await putRelatorio({ ...relatorio, compartilhamento });
  const link = urlPublicaCompartilhamento(token);
  const conteudo = montarConteudoEmailRelatorio(relatorio, link);
  return enviarEmail({ para, ...conteudo });
}
