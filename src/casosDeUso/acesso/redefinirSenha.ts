import crypto from "node:crypto";
import { tokenHash } from "../../helpers/token";

export const RESET_SENHA_HORAS = 1;

export function gerarTokenResetSenha() {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    hash: tokenHash(token),
    expiraEm: new Date(Date.now() + RESET_SENHA_HORAS * 60 * 60 * 1000).toISOString(),
  };
}

export function urlRedefinirSenha(token: string) {
  const base = (process.env.PUBLIC_APP_URL || "http://localhost:5173").replace(/\/$/, "");
  return `${base}/redefinir-senha?token=${encodeURIComponent(token)}`;
}

function escaparHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function montarEmailRedefinirSenha(nome: string, link: string) {
  const assunto = "Redefinição de senha — Bio Safe Pest";
  const texto = [
    `Olá${nome ? `, ${nome}` : ""}.`,
    "",
    "Recebemos um pedido para redefinir sua senha.",
    `Abra o link abaixo (válido por ${RESET_SENHA_HORAS}h):`,
    link,
    "",
    "Se você não pediu isso, ignore este e-mail.",
  ].join("\n");

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#eef3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#142019;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef3ef;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce8df;">
          <tr>
            <td style="background:linear-gradient(145deg,#0a3d22,#156332 62%,#197543);padding:22px 26px;">
              <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;font-weight:700;color:rgba(255,255,255,.72);">Bio Safe Pest</div>
              <div style="margin-top:8px;font-size:22px;font-weight:750;color:#ffffff;">Redefinir senha</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:#314339;">
                Olá${nome ? `, <b>${escaparHtml(nome)}</b>` : ""}. Use o botão abaixo para criar uma nova senha.
                O link expira em ${RESET_SENHA_HORAS} hora.
              </p>
              <p style="margin:0 0 22px;">
                <a href="${escaparHtml(link)}" style="display:inline-block;background:#156332;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;padding:12px 18px;">
                  Escolher nova senha
                </a>
              </p>
              <p style="margin:0;font-size:12px;line-height:1.45;color:#667169;">
                Se o botão não funcionar, copie e cole este link no navegador:<br/>
                <span style="word-break:break-all;color:#14743c;">${escaparHtml(link)}</span>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  return { assunto, html, texto };
}
