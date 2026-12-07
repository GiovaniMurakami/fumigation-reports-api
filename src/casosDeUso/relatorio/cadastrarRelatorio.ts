import { v4 as uuid } from "uuid";
import { z } from "zod";
import { normalizarLote } from "../../helpers/texto";
import { relatorioSchema } from "../../infra/api/express/schemas";
import { getById, putRelatorio } from "../../infra/dynamodb/repositorio";
import type { CadastroGlobalDoc, RelatorioDoc } from "../../infra/dynamodb/tipos";
import { gerarNumeroOs } from "./numeroOs";

const rolesEscrita = new Set(["admin", "funcionario"]);
const cadastroGlobalId = "global";

export class ErroCadastroRelatorio extends Error {
  status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

export type PerfilCadastro = {
  id: string;
  role: string;
  empresas: string[];
};

export function resolverEmpresaRelatorio(perfil: PerfilCadastro, empresaBody?: string) {
  if (perfil.empresas.length === 1) return perfil.empresas[0];
  const empresa = empresaBody?.trim() || "";
  if (perfil.empresas.length > 1) return perfil.empresas.includes(empresa) ? empresa : "";
  if (rolesEscrita.has(perfil.role)) return empresa;
  return "";
}

async function resolverAssinaturas(assinaturaIds: string[]) {
  if (!assinaturaIds.length) return [];
  const cadastro = await getById<CadastroGlobalDoc>("cadastro_global", cadastroGlobalId);
  const ids = new Set(assinaturaIds);
  return (cadastro?.assinaturas || []).filter((assinatura) => ids.has(assinatura.id));
}

export async function cadastrarRelatorio(perfil: PerfilCadastro, data: z.infer<typeof relatorioSchema>) {
  if (data.fotos.some((foto) => !foto.chave.startsWith(`fumigacao/${perfil.id}/`))) {
    throw new ErroCadastroRelatorio(400, "Uma ou mais evidências não pertencem a este usuário.");
  }

  const dataTratamento = data.dataTratamento ? new Date(data.dataTratamento) : new Date();
  const dataInicio = data.dataInicio ? new Date(data.dataInicio) : undefined;
  const dataFim = data.dataFim ? new Date(data.dataFim) : undefined;
  if (dataInicio && dataFim && dataFim < dataInicio) {
    throw new ErroCadastroRelatorio(400, "A data de fim não pode ser anterior à data de início.");
  }

  const empresa = resolverEmpresaRelatorio(perfil, data.empresa);
  if (!empresa) throw new ErroCadastroRelatorio(400, "Informe a empresa do relatório.");

  const relatorioId = uuid();
  const numeroOs = await gerarNumeroOs(dataTratamento, empresa, relatorioId);
  const lotesQuantidades = (data.lotesQuantidades || []).map((item) => ({
    lote: normalizarLote(item.lote),
    quantidade: item.quantidade.trim(),
  }));
  const lotes = [
    ...new Set([
      ...(data.lotes || []),
      ...lotesQuantidades.map((item) => item.lote),
      numeroOs,
    ].map(normalizarLote)),
  ];

  const agora = new Date().toISOString();
  const { assinaturaIds: _assinaturaIds, ...dadosRelatorio } = data;
  const relatorio: RelatorioDoc = {
    ...dadosRelatorio,
    empresa,
    assinaturas: await resolverAssinaturas(data.assinaturaIds || []),
    dataTratamento: dataTratamento.toISOString(),
    dataInicio: dataInicio ? dataInicio.toISOString() : null,
    dataFim: dataFim ? dataFim.toISOString() : null,
    lotes,
    lotesQuantidades,
    numeroOs,
    formularioTitulo: data.formularioTitulo || "Registro de controle de pragas",
    id: relatorioId,
    usuarioId: perfil.id,
    createdAt: agora,
    updatedAt: agora,
  };

  return putRelatorio(relatorio);
}
