import { vi, type Mocked } from "vitest";
import type { Relatorio } from "../../src/dominio/entidade/relatorio";
import type { PerfilUsuario, Usuario } from "../../src/dominio/entidade/usuario";
import type { ArmazenamentoGateway } from "../../src/dominio/gateway/armazenamentoGateway";
import type { CadastroGateway } from "../../src/dominio/gateway/cadastroGateway";
import type { EmailGateway } from "../../src/dominio/gateway/emailGateway";
import type { EmpresaGateway } from "../../src/dominio/gateway/empresaGateway";
import type { EstoqueGateway } from "../../src/dominio/gateway/estoqueGateway";
import type { LimiteTentativasGateway } from "../../src/dominio/gateway/limiteTentativasGateway";
import type { OsGateway } from "../../src/dominio/gateway/osGateway";
import type { PacoteGateway } from "../../src/dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../../src/dominio/gateway/relatorioGateway";
import type { UsuarioGateway } from "../../src/dominio/gateway/usuarioGateway";

export function mockUsuarioGateway(): Mocked<UsuarioGateway> {
  return {
    buscarPorId: vi.fn<UsuarioGateway["buscarPorId"]>(async () => null),
    buscarPorEmail: vi.fn<UsuarioGateway["buscarPorEmail"]>(async () => null),
    buscarPorRefreshHash: vi.fn<UsuarioGateway["buscarPorRefreshHash"]>(async () => null),
    buscarPorResetHash: vi.fn<UsuarioGateway["buscarPorResetHash"]>(async () => null),
    listar: vi.fn<UsuarioGateway["listar"]>(async () => []),
    contar: vi.fn<UsuarioGateway["contar"]>(async () => 0),
    salvar: vi.fn<UsuarioGateway["salvar"]>(async (valor) => valor),
    excluir: vi.fn<UsuarioGateway["excluir"]>(async () => undefined),
    limparRefreshPorHash: vi.fn<UsuarioGateway["limparRefreshPorHash"]>(async () => undefined),
  };
}

export function mockEmpresaGateway(): Mocked<EmpresaGateway> {
  return {
    listar: vi.fn<EmpresaGateway["listar"]>(async () => []),
    buscarPorId: vi.fn<EmpresaGateway["buscarPorId"]>(async () => null),
    existePorNome: vi.fn<EmpresaGateway["existePorNome"]>(async () => false),
    salvar: vi.fn<EmpresaGateway["salvar"]>(async (empresa) => empresa),
  };
}

export function mockCadastroGateway(): Mocked<CadastroGateway> {
  return {
    buscarCadastroGlobal: vi.fn<CadastroGateway["buscarCadastroGlobal"]>(async () => null),
    salvarCadastroGlobal: vi.fn<CadastroGateway["salvarCadastroGlobal"]>(async (cadastro) => cadastro),
    listarItens: vi.fn<CadastroGateway["listarItens"]>(async () => []),
    sincronizarItensPorNome: vi.fn<CadastroGateway["sincronizarItensPorNome"]>(async (_tipo, nomes) => nomes.map((nome) => ({ id: `id-${nome}`, nome, ativo: true }))),
  };
}

export function mockRelatorioGateway(): Mocked<RelatorioGateway> {
  return {
    listar: vi.fn<RelatorioGateway["listar"]>(async () => []),
    buscarPorId: vi.fn<RelatorioGateway["buscarPorId"]>(async () => null),
    buscarPorTokenCompartilhamento: vi.fn<RelatorioGateway["buscarPorTokenCompartilhamento"]>(async () => null),
    salvar: vi.fn<RelatorioGateway["salvar"]>(async (valor) => valor),
    excluir: vi.fn<RelatorioGateway["excluir"]>(async () => undefined),
  };
}

export function mockPacoteGateway(): Mocked<PacoteGateway> {
  return {
    buscarPorId: vi.fn<PacoteGateway["buscarPorId"]>(async () => null),
    buscarPorTokenHash: vi.fn<PacoteGateway["buscarPorTokenHash"]>(async () => null),
    salvar: vi.fn<PacoteGateway["salvar"]>(async (pacote) => pacote),
  };
}

export function mockOsGateway(seq = 1): Mocked<OsGateway> {
  return {
    maiorSequencia: vi.fn<OsGateway["maiorSequencia"]>(async () => 0),
    incrementarContador: vi.fn<OsGateway["incrementarContador"]>(async (input) => ({ dataKey: input.dataKey, seq })),
  };
}

export function mockEstoqueGateway(): Mocked<EstoqueGateway> {
  return {
    baixarCarregamento: vi.fn<EstoqueGateway["baixarCarregamento"]>(async () => ({ ok: true as const, skipped: false, data: {} })),
    estornarCarregamento: vi.fn<EstoqueGateway["estornarCarregamento"]>(async () => ({ ok: true as const, skipped: false, data: {} })),
    consultarDisponivel: vi.fn<EstoqueGateway["consultarDisponivel"]>(async () => ({ configurado: false as const })),
  };
}

export function mockEmailGateway(): Mocked<EmailGateway> {
  return {
    enviar: vi.fn<EmailGateway["enviar"]>(async (mensagem) => ({ enviado: true as const, destinatarios: mensagem.para })),
  };
}

/** Armazenamento sem bucket por padrão (URLs não são assinadas). */
export function mockArmazenamentoGateway(configurado = false): Mocked<ArmazenamentoGateway> {
  return {
    configurado: vi.fn<ArmazenamentoGateway["configurado"]>(() => configurado),
    hostPublico: vi.fn<ArmazenamentoGateway["hostPublico"]>(() => (configurado ? "bucket-teste.s3.us-east-1.amazonaws.com" : "")),
    gerarUrlUpload: vi.fn<ArmazenamentoGateway["gerarUrlUpload"]>(async () => null),
    assinarUrl: vi.fn<ArmazenamentoGateway["assinarUrl"]>(async (chave: string) => (configurado ? `https://assinado/${chave}` : null)),
    baixar: vi.fn<ArmazenamentoGateway["baixar"]>(),
  };
}

/** Limitador em memória (janela fixa pelo relógio, como o do DynamoDB). */
export class LimiteTentativasMemoria implements LimiteTentativasGateway {
  contadores = new Map<string, number>();

  private chave(chave: string, janelaSegundos: number) {
    const agora = Math.floor(Date.now() / 1000);
    return `${chave}|${agora - (agora % janelaSegundos)}`;
  }

  async contar(chave: string, janelaSegundos: number) {
    return this.contadores.get(this.chave(chave, janelaSegundos)) || 0;
  }

  async registrar(chave: string, janelaSegundos: number) {
    const id = this.chave(chave, janelaSegundos);
    const total = (this.contadores.get(id) || 0) + 1;
    this.contadores.set(id, total);
    return total;
  }

  async limpar(chave: string, janelaSegundos: number) {
    this.contadores.delete(this.chave(chave, janelaSegundos));
  }
}

export function usuarioFake(parcial: Partial<Usuario> = {}): Usuario {
  return {
    id: "u1",
    nome: "Usuária",
    email: "usuaria@teste.com",
    senhaHash: "hash",
    role: "admin",
    status: "ativo",
    empresas: [],
    tiposControle: [],
    ...parcial,
  };
}

export function perfilFake(parcial: Partial<PerfilUsuario> = {}): PerfilUsuario {
  return {
    id: "u1",
    nome: "Usuária",
    email: "usuaria@teste.com",
    role: "admin",
    status: "ativo",
    empresas: [],
    empresa: "",
    tiposControle: [],
    ...parcial,
  };
}

export function relatorioFake(parcial: Partial<Relatorio> = {}): Relatorio {
  return {
    id: "r1",
    usuarioId: "u1",
    empresa: "Acme",
    cliente: "Cliente A",
    tipoControle: "Fumigação",
    numeroOs: "OS-010326/001",
    dataTratamento: "2026-03-01T12:00:00.000Z",
    lotes: [],
    lotesQuantidades: [],
    fotos: [],
    ...parcial,
  };
}

/** Executa e devolve o ErroPersonalizado lançado (falha se nada for lançado). */
export async function capturarErro(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (error) {
    return error as { status: number; message: string; corpoResposta(): Record<string, unknown> };
  }
  throw new Error("Esperava erro, mas o caso de uso concluiu.");
}
