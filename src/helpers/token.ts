import crypto from "node:crypto";

/** Hash de tokens persistidos (refresh, share, reset). SHA3-256 é PQ-ready. */
export const tokenHash = (token: string) =>
  crypto.createHash("sha3-256").update(token).digest("hex");

export const gerarTokenSeguro = (bytes: number) => crypto.randomBytes(bytes).toString("base64url");
