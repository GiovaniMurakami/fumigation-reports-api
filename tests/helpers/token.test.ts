import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { tokenHash } from "../../src/helpers/token";
import { JWT_ALGORITHM, JWT_SECRET_MIN_BYTES, obterJwtAlgorithm, obterJwtSecret } from "../../src/helpers/env";

describe("tokenHash", () => {
  it("usa SHA3-256", () => {
    const token = "exemplo-token";
    const esperado = crypto.createHash("sha3-256").update(token).digest("hex");
    expect(tokenHash(token)).toBe(esperado);
    expect(tokenHash(token)).not.toBe(crypto.createHash("sha256").update(token).digest("hex"));
  });
});

describe("JWT PQ-ready", () => {
  it("exige JWT_SECRET com tamanho mínimo", () => {
    const anterior = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "curto";
    expect(() => obterJwtSecret()).toThrow(/pelo menos/);
    process.env.JWT_SECRET = "x".repeat(JWT_SECRET_MIN_BYTES);
    expect(obterJwtSecret().length).toBe(JWT_SECRET_MIN_BYTES);
    process.env.JWT_SECRET = anterior;
  });

  it("exige JWT_SECRET configurado", () => {
    const anterior = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    expect(() => obterJwtSecret()).toThrow(/não configurado/);
    process.env.JWT_SECRET = anterior;
  });

  it("default do algoritmo é HS384", () => {
    const anterior = process.env.JWT_ALGORITHM;
    delete process.env.JWT_ALGORITHM;
    expect(obterJwtAlgorithm()).toBe(JWT_ALGORITHM);
    process.env.JWT_ALGORITHM = anterior;
  });

  it("aceita HS512/HS256 e ignora valores desconhecidos", () => {
    const anterior = process.env.JWT_ALGORITHM;
    process.env.JWT_ALGORITHM = "hs512";
    expect(obterJwtAlgorithm()).toBe("HS512");
    process.env.JWT_ALGORITHM = "RS256";
    expect(obterJwtAlgorithm()).toBe(JWT_ALGORITHM);
    if (anterior === undefined) delete process.env.JWT_ALGORITHM;
    else process.env.JWT_ALGORITHM = anterior;
  });

  it("verify rejeita token assinado com algoritmo diferente", () => {
    const secret = "s".repeat(48);
    const hs256 = jwt.sign({ id: "u1" }, secret, { algorithm: "HS256", expiresIn: "1h" });
    expect(() => jwt.verify(hs256, secret, { algorithms: ["HS384"] })).toThrow(/invalid algorithm|alg/);
    const hs384 = jwt.sign({ id: "u1" }, secret, { algorithm: "HS384", expiresIn: "1h" });
    const payload = jwt.verify(hs384, secret, { algorithms: ["HS384"] }) as { id: string };
    expect(payload.id).toBe("u1");
  });
});
