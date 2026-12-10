const URL_APP_LOCAL = "http://localhost:5173";

const basePublica = () => (process.env.PUBLIC_APP_URL || "").replace(/\/$/, "");

export function urlPublicaCompartilhamento(token: string) {
  const base = basePublica();
  return base && token ? `${base}/compartilhado/${token}` : "";
}

export function urlPublicaPacote(token: string) {
  const base = basePublica();
  return base && token ? `${base}/pacote/${token}` : "";
}

/** Link do relatório compartilhado, com fallback local quando PUBLIC_APP_URL não está definido. */
export const urlCompartilhamentoOuLocal = (token: string) =>
  urlPublicaCompartilhamento(token) || `${URL_APP_LOCAL}/compartilhado/${token}`;

export const urlPacoteOuLocal = (token: string) =>
  urlPublicaPacote(token) || `${URL_APP_LOCAL}/pacote/${token}`;

export function urlRedefinirSenha(token: string) {
  const base = (process.env.PUBLIC_APP_URL || URL_APP_LOCAL).replace(/\/$/, "");
  return `${base}/redefinir-senha?token=${encodeURIComponent(token)}`;
}
