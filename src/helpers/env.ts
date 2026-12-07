export function obterJwtSecret() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET não configurado");
  return process.env.JWT_SECRET;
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
}
