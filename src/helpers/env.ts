/** Algoritmo HMAC JWT (PQ-ready: HS384 + segredo ≥ 256 bits). */
export const JWT_ALGORITHM = "HS384" as const;
export const JWT_SECRET_MIN_BYTES = 32;

export function obterJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET não configurado");
  const bytes = Buffer.byteLength(secret, "utf8");
  if (bytes < JWT_SECRET_MIN_BYTES) {
    throw new Error(
      `JWT_SECRET deve ter pelo menos ${JWT_SECRET_MIN_BYTES} bytes (tem ${bytes}). Gere um segredo longo (≥ 48 caracteres base64url).`,
    );
  }
  return secret;
}

export function obterJwtAlgorithm() {
  const raw = String(process.env.JWT_ALGORITHM || JWT_ALGORITHM).trim().toUpperCase();
  if (raw === "HS384" || raw === "HS512" || raw === "HS256") {
    return raw as "HS384" | "HS512" | "HS256";
  }
  return JWT_ALGORITHM;
}

export function obterCorsOrigin() {
  if (process.env.CORS_ORIGIN === "*") return true;
  return process.env.CORS_ORIGIN?.split(",").map(valor => valor.trim()).filter(Boolean);
}

export function validarConfiguracaoRuntime() {
  if (!process.env.DYNAMODB_RELATORIOS_TABLE && !process.env.AWS_REGION && !process.env.AWS_DEFAULT_REGION) {
    // Tabela tem default GalpexRelatorios; exige credenciais AWS em runtime.
  }
  obterJwtSecret();
  obterJwtAlgorithm();
}
