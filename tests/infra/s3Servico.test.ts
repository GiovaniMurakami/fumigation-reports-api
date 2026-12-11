import { S3Servico } from "../../src/infra/services/s3Servico";

describe("S3Servico.gerarUrlUpload", () => {
  it("assina Content-Type e Content-Length do upload", async () => {
    vi.stubEnv("AWS_ACCESS_KEY_ID", "AKIATESTE");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "segredo-teste");
    vi.stubEnv("AWS_SESSION_TOKEN", "");
    const upload = await S3Servico.criar().gerarUrlUpload({ usuarioId: "u1", nome: "a.png", contentType: "image/png", tamanho: 1234, chaveId: "id" });

    const url = new URL(upload!.uploadUrl);
    expect(url.protocol).toBe("https:");
    expect(url.searchParams.get("X-Amz-SignedHeaders")!.split(";")).toEqual(expect.arrayContaining(["content-length", "content-type", "host"]));
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  });
});
