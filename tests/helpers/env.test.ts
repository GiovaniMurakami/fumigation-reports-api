import { CORS_ORIGIN_LOCAL, obterCorsOrigin, obterJwtSecret, obterShareTokenSecret, validarConfiguracaoRuntime } from "../../src/helpers/env";

describe("segredos", () => {
  it("recusa o placeholder do .env.example e valores genéricos", () => {
    for (const valor of ["troque-este-segredo-por-um-valor-longo-e-aleatorio-123", "changeme", "segredo"]) {
      vi.stubEnv("JWT_SECRET", valor);
      expect(() => obterJwtSecret()).toThrow(/exemplo/);
    }
  });

  it("SHARE_TOKEN_SECRET é opcional, mas quando informado segue as mesmas regras", () => {
    vi.stubEnv("SHARE_TOKEN_SECRET", "");
    expect(obterShareTokenSecret()).toBe("");
    vi.stubEnv("SHARE_TOKEN_SECRET", "curto");
    expect(() => validarConfiguracaoRuntime()).toThrow(/SHARE_TOKEN_SECRET/);
  });
});

describe("obterCorsOrigin", () => {
  it("lista explícita, sem curinga", () => {
    vi.stubEnv("CORS_ORIGIN", "https://a.com, https://b.com");
    expect(obterCorsOrigin()).toEqual(["https://a.com", "https://b.com"]);
    vi.stubEnv("CORS_ORIGIN", "https://a.com,*");
    expect(() => obterCorsOrigin()).toThrow(/\*/);
  });

  it("vazio libera só o front local fora de produção e falha na Lambda", () => {
    vi.stubEnv("CORS_ORIGIN", "");
    expect(obterCorsOrigin()).toEqual([CORS_ORIGIN_LOCAL]);
    vi.stubEnv("AWS_LAMBDA_FUNCTION_NAME", "api");
    expect(() => obterCorsOrigin()).toThrow(/não configurado/);
  });
});
