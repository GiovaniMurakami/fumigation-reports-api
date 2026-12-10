import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { EmailGateway, MensagemEmail, ResultadoEnvioEmail } from "../../dominio/gateway/emailGateway";

export class SesServico implements EmailGateway {
  private cliente: SESv2Client | null = null;

  private constructor() {}

  public static criar() {
    return new SesServico();
  }

  private obterCliente() {
    const region = process.env.SES_REGION || process.env.AWS_REGION || "us-east-1";
    return this.cliente ??= new SESv2Client({ region });
  }

  public async enviar({ para, assunto, html, texto }: MensagemEmail): Promise<ResultadoEnvioEmail> {
    const from = (process.env.SES_FROM_EMAIL || "").trim();
    if (!from) {
      console.warn("SES_FROM_EMAIL não configurado; e-mail não enviado.");
      return { enviado: false, motivo: "SES_FROM_EMAIL ausente" };
    }

    const destinatarios = [...new Set(para.map((email) => email.trim().toLowerCase()).filter(Boolean))];
    if (!destinatarios.length) {
      return { enviado: false, motivo: "sem destinatários" };
    }

    await this.obterCliente().send(new SendEmailCommand({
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

    return { enviado: true, destinatarios };
  }
}
