type LinhaBaixa = {
  lote: string;
  quantidade: string | number;
  produto?: string;
};

function obterBaseUrl() {
  return (process.env.ESTOQUE_API_URL || "").replace(/\/$/, "");
}

function obterServiceKey() {
  return process.env.ESTOQUE_SERVICE_KEY || "";
}

function estoqueHabilitado() {
  // Temporariamente desligada: exige ESTOQUE_INTEGRACAO_ATIVA=true para voltar a baixar/estornar.
  if (String(process.env.ESTOQUE_INTEGRACAO_ATIVA || "").toLowerCase() !== "true") {
    return false;
  }
  return Boolean(obterBaseUrl() && obterServiceKey());
}

async function chamarEstoque(path: string, body: unknown) {
  if (!estoqueHabilitado()) {
    console.warn("Integração de estoque desabilitada (ESTOQUE_INTEGRACAO_ATIVA / URL / KEY).");
    return { ok: true, skipped: true, data: null };
  }

  const response = await fetch(`${obterBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-estoque-service-key": obterServiceKey(),
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const mensagem = data.mensagem || `Falha na integração de estoque (${response.status}).`;
    const error = new Error(mensagem) as Error & { status?: number };
    error.status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw error;
  }
  return { ok: true, skipped: false, data };
}

export function ehCarregamento(tipoControle?: string | null) {
  return String(tipoControle || "").trim() === "Carregamento";
}

export async function baixarEstoqueCarregamento(input: {
  relatorioId: string;
  produto?: string;
  lotesQuantidades?: LinhaBaixa[];
  usuarioId?: string;
  usuarioNome?: string;
}) {
  if (!input.lotesQuantidades?.length) return { ok: true, skipped: true, data: null };
  return chamarEstoque("/integracao/baixa-carregamento", {
    relatorioId: input.relatorioId,
    produto: input.produto || "",
    lotesQuantidades: input.lotesQuantidades,
    usuarioId: input.usuarioId || "",
    usuarioNome: input.usuarioNome || "",
  });
}

export async function estornarEstoqueCarregamento(input: {
  relatorioId: string;
  usuarioId?: string;
  usuarioNome?: string;
}) {
  return chamarEstoque("/integracao/estorno-carregamento", {
    relatorioId: input.relatorioId,
    usuarioId: input.usuarioId || "",
    usuarioNome: input.usuarioNome || "",
  });
}
