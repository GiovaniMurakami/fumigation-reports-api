import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

let sesClient: SESv2Client | null = null;

const obterSesClient = () => {
  const region = process.env.SES_REGION || process.env.AWS_REGION || "us-east-1";
  return sesClient ??= new SESv2Client({ region });
};

export async function enviarEmail({
  para,
  assunto,
  html,
  texto,
}: {
  para: string[];
  assunto: string;
  html: string;
  texto: string;
}) {
  const from = (process.env.SES_FROM_EMAIL || "").trim();
  if (!from) {
    console.warn("SES_FROM_EMAIL não configurado; e-mail não enviado.");
    return { enviado: false as const, motivo: "SES_FROM_EMAIL ausente" };
  }

  const destinatarios = [...new Set(para.map(email => email.trim().toLowerCase()).filter(Boolean))];
  if (!destinatarios.length) {
    return { enviado: false as const, motivo: "sem destinatários" };
  }

  await obterSesClient().send(new SendEmailCommand({
    FromEmailAddress: from,
    Destination: { ToAddresses: destinatarios },
    Content: {
      Simple: {
        Subject: { Data: assunto, Charset: "UTF-8" },
        Body: {
          Html: { Data: html, Charset: "UTF-8" },
          Text: { Data: texto, Charset: "UTF-8" },
        },
      },
    },
  }));

  return { enviado: true as const, destinatarios };
}
