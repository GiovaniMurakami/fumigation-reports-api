import assert from "node:assert/strict";
import { describe, it } from "node:test";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { tokenHash } from "./token";
import { JWT_ALGORITHM, JWT_SECRET_MIN_BYTES, obterJwtAlgorithm, obterJwtSecret } from "./env";

describe("tokenHash", () => {
  it("usa SHA3-256", () => {
    const token = "exemplo-token";
    const esperado = crypto.createHash("sha3-256").update(token).digest("hex");
    assert.equal(tokenHash(token), esperado);
    assert.notEqual(
      tokenHash(token),
      crypto.createHash("sha256").update(token).digest("hex"),
    );
  });
});

describe("JWT PQ-ready", () => {
  it("exige JWT_SECRET com tamanho mínimo", () => {
    const anterior = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "curto";
    assert.throws(() => obterJwtSecret(), /pelo menos/);
    process.env.JWT_SECRET = "x".repeat(JWT_SECRET_MIN_BYTES);
    assert.equal(obterJwtSecret().length, JWT_SECRET_MIN_BYTES);
    process.env.JWT_SECRET = anterior;
  });

  it("default do algoritmo é HS384", () => {
    const anterior = process.env.JWT_ALGORITHM;
    delete process.env.JWT_ALGORITHM;
    assert.equal(obterJwtAlgorithm(), JWT_ALGORITHM);
    process.env.JWT_ALGORITHM = anterior;
  });

  it("verify rejeita token assinado com algoritmo diferente", () => {
    const secret = "s".repeat(48);
    const hs256 = jwt.sign({ id: "u1" }, secret, { algorithm: "HS256", expiresIn: "1h" });
    assert.throws(
      () => jwt.verify(hs256, secret, { algorithms: ["HS384"] }),
      /invalid algorithm|alg/,
    );
    const hs384 = jwt.sign({ id: "u1" }, secret, { algorithm: "HS384", expiresIn: "1h" });
    const payload = jwt.verify(hs384, secret, { algorithms: ["HS384"] }) as { id: string };
    assert.equal(payload.id, "u1");
  });
});
