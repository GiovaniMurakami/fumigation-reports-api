import {
  ErroIntegracaoEstoque,
  type BaixaCarregamentoInput,
  type ConsultaEstoqueDisponivel,
  type EstornoCarregamentoInput,
  type EstoqueGateway,
  type ResultadoIntegracaoEstoque,
} from "../../dominio/gateway/estoqueGateway";

const baseUrl = () => (process.env.ESTOQUE_API_URL || "").replace(/\/$/, "");
const serviceKey = () => process.env.ESTOQUE_SERVICE_KEY || "";

/** Baixa/estorno ficam desligados até ESTOQUE_INTEGRACAO_ATIVA=true (além de URL e chave). */
function integracaoAtiva() {
  if (String(process.env.ESTOQUE_INTEGRACAO_ATIVA || "").toLowerCase() !== "true") return false;
  return Boolean(baseUrl() && serviceKey());
}

const ignorado: ResultadoIntegracaoEstoque = { ok: true, skipped: true, data: null };

export class EstoqueServico implements EstoqueGateway {
  private constructor() {}

  public static criar() {
    return new EstoqueServico();
  }

  private async chamar(path: string, body: unknown): Promise<ResultadoIntegracaoEstoque> {
    if (!integracaoAtiva()) {
      console.warn("Integração de estoque desabilitada (ESTOQUE_INTEGRACAO_ATIVA / URL / KEY).");
      return ignorado;
    }

    const response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-estoque-service-key": serviceKey(),
      },
      body: JSON.stringify(body),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Mensagem do estoque só para log (erroEstoque); o cliente recebe texto fixo.
      const mensagem = `Estoque respondeu ${response.status} em ${path}: ${String(data.mensagem || "").slice(0, 300)}`;
      const status = response.status >= 400 && response.status < 600 ? response.status : 502;
      throw new ErroIntegracaoEstoque(mensagem, status);
    }
    return { ok: true, skipped: false, data };
  }

  public async baixarCarregamento(input: BaixaCarregamentoInput) {
    if (!input.lotesQuantidades?.length) return ignorado;
    return this.chamar("/integracao/baixa-carregamento", {
      relatorioId: input.relatorioId,
      produto: input.produto || "",
      lotesQuantidades: input.lotesQuantidades,
      usuarioId: input.usuarioId || "",
      usuarioNome: input.usuarioNome || "",
    });
  }

  public async estornarCarregamento(input: EstornoCarregamentoInput) {
    return this.chamar("/integracao/estorno-carregamento", {
      relatorioId: input.relatorioId,
      usuarioId: input.usuarioId || "",
      usuarioNome: input.usuarioNome || "",
    });
  }

  /** Consulta com o token do próprio usuário; não depende de ESTOQUE_INTEGRACAO_ATIVA. */
  public async consultarDisponivel(input: { lote?: string; authorization: string }): Promise<ConsultaEstoqueDisponivel> {
    const base = baseUrl();
    if (!base || !serviceKey()) return { configurado: false };

    const params = new URLSearchParams();
    params.set("status", "disponivel");
    if (input.lote?.trim()) params.set("lote", input.lote.trim());

    const response = await fetch(`${base}/estoque?${params.toString()}`, {
      headers: { Authorization: input.authorization },
    });
    const data = await response.json().catch(() => ({}));
    return { configurado: true, ok: response.ok, status: response.status, data };
  }
}
