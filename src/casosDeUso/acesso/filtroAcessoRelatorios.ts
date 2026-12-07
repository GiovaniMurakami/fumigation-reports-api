const rolesEscrita = new Set(["admin", "funcionario"]);

export function normalizarTiposControle(usuario: { tiposControle?: unknown }) {
  const lista = Array.isArray(usuario.tiposControle) ? usuario.tiposControle : [];
  return [...new Set(lista.map((item) => String(item || "").trim()).filter(Boolean))];
}

export function normalizarEmpresasPerfil(usuario: {
  empresas?: unknown;
  empresa?: unknown;
}) {
  const empresas = Array.isArray(usuario.empresas) ? usuario.empresas : [];
  const legado = typeof usuario.empresa === "string" ? [usuario.empresa] : [];
  return [...new Set([...empresas, ...legado].map((item) => String(item || "").trim()).filter(Boolean))];
}

/**
 * Filtro Mongo de listagem/detalhe.
 * - empresas vazias + role escrita → sem filtro de empresa
 * - empresas vazias + leitor → empresa impossível
 * - tiposControle vazio → vê todos os tipos
 * - tiposControle preenchido → só esses tipos
 */
export function filtroAcessoRelatorios(perfil: {
  role?: string;
  empresas?: string[];
  tiposControle?: string[];
}) {
  const role = perfil.role || "leitor";
  const empresas = Array.isArray(perfil.empresas) ? perfil.empresas : [];
  const tiposControle = Array.isArray(perfil.tiposControle) ? perfil.tiposControle : [];
  const filtro: Record<string, unknown> = {};

  if (rolesEscrita.has(role) && !empresas.length) {
    // acesso global a empresas
  } else if (!empresas.length) {
    filtro.empresa = "__sem_empresa_vinculada__";
  } else {
    filtro.empresa = { $in: empresas };
  }

  if (tiposControle.length) {
    filtro.tipoControle = { $in: tiposControle };
  }

  return filtro;
}

export function usuarioPodeVerTipo(
  tiposControle: string[] | undefined | null,
  tipoControle: string,
) {
  const liberados = Array.isArray(tiposControle) ? tiposControle.filter(Boolean) : [];
  if (!liberados.length) return true;
  return liberados.includes(tipoControle);
}

/** Mesma regra de filtroAcessoRelatorios, em predicado JS (DynamoDB). */
export function relatorioVisivelPara(
  perfil: {
    role?: string;
    empresas?: string[];
    tiposControle?: string[];
  },
  relatorio: { empresa?: string; tipoControle?: string },
) {
  const role = perfil.role || "leitor";
  const empresas = Array.isArray(perfil.empresas) ? perfil.empresas : [];
  const tiposControle = Array.isArray(perfil.tiposControle) ? perfil.tiposControle : [];

  if (rolesEscrita.has(role) && !empresas.length) {
    // acesso global a empresas
  } else if (!empresas.length) {
    return false;
  } else if (!empresas.includes(String(relatorio.empresa || ""))) {
    return false;
  }

  if (tiposControle.length && !tiposControle.includes(String(relatorio.tipoControle || ""))) {
    return false;
  }

  return true;
}

export function empresaVisivelPara(
  perfil: { role?: string; empresas?: string[] },
  empresaNome: string,
) {
  const role = perfil.role || "leitor";
  const empresas = Array.isArray(perfil.empresas) ? perfil.empresas : [];
  if (rolesEscrita.has(role) && !empresas.length) return true;
  if (!empresas.length) return false;
  return empresas.includes(empresaNome);
}
