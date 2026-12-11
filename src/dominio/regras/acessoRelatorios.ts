import type { PerfilUsuario, Usuario, UsuarioPublico } from "../entidade/usuario";

export const ROLES_ESCRITA = new Set(["admin", "funcionario"]);

type PerfilAcesso = {
  role?: string;
  empresas?: string[];
  tiposControle?: string[];
};

export function normalizarTiposControle(usuario: { tiposControle?: unknown }) {
  const lista = Array.isArray(usuario.tiposControle) ? usuario.tiposControle : [];
  return [...new Set(lista.map((item) => String(item || "").trim()).filter(Boolean))];
}

export function normalizarEmpresasPerfil(usuario: { empresas?: unknown; empresa?: unknown }) {
  const empresas = Array.isArray(usuario.empresas) ? usuario.empresas : [];
  const legado = typeof usuario.empresa === "string" ? [usuario.empresa] : [];
  return [...new Set([...empresas, ...legado].map((item) => String(item || "").trim()).filter(Boolean))];
}

/**
 * Sem role/status o perfil fica com o menor privilégio (leitor pendente).
 * Legados devem ser migrados antes (scripts/migrarRoleStatusUsuarios.ts).
 */
export function perfilUsuario(usuario: Usuario): PerfilUsuario {
  const empresas = normalizarEmpresasPerfil(usuario);
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    role: usuario.role || "leitor",
    status: usuario.status || "pendente",
    empresas,
    empresa: empresas[0] || "",
    tiposControle: normalizarTiposControle(usuario),
  };
}

export function usuarioPublico(usuario: Usuario): UsuarioPublico {
  const perfil = perfilUsuario(usuario);
  return {
    id: perfil.id,
    nome: perfil.nome,
    email: perfil.email,
    role: perfil.role,
    status: perfil.status,
    empresa: perfil.empresa,
    empresas: perfil.empresas,
    tiposControle: perfil.tiposControle,
  };
}

export const usuarioAtivo = (perfil: { status: string }) => perfil.status === "ativo";

export const podeEscrever = (perfil: { role: string }) => ROLES_ESCRITA.has(perfil.role);

export const ehAdmin = (perfil: { role: string }) => perfil.role === "admin";

/** Admin vinculado a empresas: só administra usuários e empresas desse conjunto. */
export const adminRestrito = (perfil: { role: string; empresas: string[] }) => ehAdmin(perfil) && perfil.empresas.length > 0;

export const contidoEm = (itens: string[], permitidos: string[]) => itens.every((item) => permitidos.includes(item));

/** Admin restrito alcança usuários com empresas dentro das suas e cadastros pendentes ainda sem empresa. */
export function usuarioAdministravelPor(admin: PerfilUsuario, alvo: Usuario) {
  if (!adminRestrito(admin)) return true;
  const perfilAlvo = perfilUsuario(alvo);
  if (!perfilAlvo.empresas.length) return perfilAlvo.status === "pendente";
  return contidoEm(perfilAlvo.empresas, admin.empresas);
}

/** Perfis de escrita sem empresas vinculadas têm acesso global. */
function empresaLiberada(perfil: PerfilAcesso, empresa: string) {
  const role = perfil.role || "leitor";
  const empresas = Array.isArray(perfil.empresas) ? perfil.empresas : [];
  if (ROLES_ESCRITA.has(role) && !empresas.length) return true;
  if (!empresas.length) return false;
  return empresas.includes(empresa);
}

export function usuarioPodeVerTipo(tiposControle: string[] | undefined | null, tipoControle: string) {
  const liberados = Array.isArray(tiposControle) ? tiposControle.filter(Boolean) : [];
  if (!liberados.length) return true;
  return liberados.includes(tipoControle);
}

/**
 * - empresas vazias + role escrita → todas as empresas
 * - empresas vazias + leitor → nenhuma
 * - tiposControle vazio → todos os tipos; preenchido → só esses
 */
export function relatorioVisivelPara(perfil: PerfilAcesso, relatorio: { empresa?: string; tipoControle?: string }) {
  if (!empresaLiberada(perfil, String(relatorio.empresa || ""))) return false;
  const tiposControle = Array.isArray(perfil.tiposControle) ? perfil.tiposControle : [];
  return !tiposControle.length || tiposControle.includes(String(relatorio.tipoControle || ""));
}

export function empresaVisivelPara(perfil: { role?: string; empresas?: string[] }, empresaNome: string) {
  return empresaLiberada(perfil, empresaNome);
}

/** Empresa a gravar no relatório conforme as empresas do perfil ("" quando não permitida). */
export function resolverEmpresaRelatorio(perfil: { role: string; empresas: string[] }, empresaBody?: string) {
  if (perfil.empresas.length === 1) return perfil.empresas[0];
  const empresa = empresaBody?.trim() || "";
  if (perfil.empresas.length > 1) return perfil.empresas.includes(empresa) ? empresa : "";
  if (ROLES_ESCRITA.has(perfil.role)) return empresa;
  return "";
}
