export type MensagemEmail = {
  para: string[];
  assunto: string;
  html: string;
  texto: string;
};

export type ResultadoEnvioEmail =
  | { enviado: true; destinatarios: string[] }
  | { enviado: false; motivo: string };

export interface EmailGateway {
  enviar(mensagem: MensagemEmail): Promise<ResultadoEnvioEmail>;
}
