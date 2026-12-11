/** Algoritmo HMAC JWT (PQ-ready: HS384 + segredo ≥ 256 bits). */
export const JWT_ALGORITHM = "HS384" as const;
export const JWT_SECRET_MIN_BYTES = 32;
export const JWT_ISSUER_PADRAO = "fumigation-reports-api";
export const JWT_AUDIENCE_PADRAO = "fumigation-reports-api";
export const CORS_ORIGIN_LOCAL = "http://localhost:5173";

const SEGREDOS_PLACEHOLDER = new Set([
  "changeme",
  "change-me",
  "secret",
  "segredo",
  "jwt-secret",
  "your-secret",
  "your_jwt_secret",
  "seu-segredo",
]);

/** Fora da Lambda e sem NODE_ENV=production (dev local / testes). */
export function ambienteLocal() {
  return !process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NODE_ENV !== "production";
}

function validarSegredo(nome: string, segredo: string) {
  const normalizado = segredo.trim().toLowerCase();
  if (normalizado.startsWith("troque") || SEGREDOS_PLACEHOLDER.has(normalizado)) {
    throw new Error(`${nome} ainda é o valor de exemplo. Gere um novo com: openssl rand -base64 48`);
  }
  const bytes = Buffer.byteLength(segredo, "utf8");
  if (bytes < JWT_SECRET_MIN_BYTES) {
    throw new Error(
      `${nome} deve ter pelo menos ${JWT_SECRET_MIN_BYTES} bytes (tem ${bytes}). Gere um segredo longo (≥ 48 caracteres base64url).`,
    );
  }
  return segredo;
}

export function obterJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET não configurado");
  return validarSegredo("JWT_SECRET", secret);
}

/** Segredo dedicado dos links públicos; vazio = derivado do JWT_SECRET (HKDF). */
export function obterShareTokenSecret() {
  const secret = process.env.SHARE_TOKEN_SECRET;
  return secret ? validarSegredo("SHARE_TOKEN_SECRET", secret) : "";
}

export function obterJwtAlgorithm() {
  const raw = String(process.env.JWT_ALGORITHM || JWT_ALGORITHM).trim().toUpperCase();
  if (raw === "HS384" || raw === "HS512" || raw === "HS256") {
    return raw as "HS384" | "HS512" | "HS256";
  }
  return JWT_ALGORITHM;
}

export const obterJwtIssuer = () => process.env.JWT_ISSUER?.trim() || JWT_ISSUER_PADRAO;

export const obterJwtAudience = () => process.env.JWT_AUDIENCE?.trim() || JWT_AUDIENCE_PADRAO;

/** Lista explícita de origens; "*" não é aceito. Sem CORS_ORIGIN só o front local é liberado (fora de produção). */
export function obterCorsOrigin() {
  const origens = (process.env.CORS_ORIGIN || "").split(",").map(valor => valor.trim()).filter(Boolean);
  if (origens.includes("*")) throw new Error("CORS_ORIGIN não pode ser \"*\". Informe as origens separadas por vírgula.");
  if (origens.length) return origens;
  if (ambienteLocal()) return [CORS_ORIGIN_LOCAL];
  throw new Error("CORS_ORIGIN não configurado");
}

export function validarConfiguracaoRuntime() {
  obterJwtSecret();
  obterShareTokenSecret();
  obterJwtAlgorithm();
  obterCorsOrigin();
}
