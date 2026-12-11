import crypto from "node:crypto";
import { obterJwtSecret, obterShareTokenSecret } from "./env";

/** Hash de tokens persistidos (refresh, share, reset). SHA3-256 é PQ-ready. */
export const tokenHash = (token: string) =>
  crypto.createHash("sha3-256").update(token).digest("hex");

export const gerarTokenSeguro = (bytes: number) => crypto.randomBytes(bytes).toString("base64url");

const ROTULO_HKDF_COMPARTILHAMENTO = "fumigation-reports-api/share-token/v1";

/** SHARE_TOKEN_SECRET ou chave derivada do JWT_SECRET (rótulo próprio: não reaproveita a chave do JWT). */
function chaveCompartilhamento() {
  const dedicado = obterShareTokenSecret();
  if (dedicado) return Buffer.from(dedicado, "utf8");
  return Buffer.from(crypto.hkdfSync("sha384", obterJwtSecret(), "", ROTULO_HKDF_COMPARTILHAMENTO, 32));
}

/**
 * Token público determinístico: o link pode ser remontado sem guardar o token em claro.
 * Trocar `versao` (revogação) gera outro token.
 */
export function derivarTokenCompartilhamento(tipo: "relatorio" | "pacote", id: string, versao: number) {
  return crypto.createHmac("sha256", chaveCompartilhamento()).update(`${tipo}:${id}:${versao}`).digest("base64url");
}
