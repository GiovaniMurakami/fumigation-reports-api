import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Express, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { v4 as uuid } from "uuid";
import { z } from "zod";
import {
  empresaVisivelPara,
  normalizarEmpresasPerfil,
  normalizarTiposControle,
  relatorioVisivelPara,
} from "../../../casosDeUso/acesso/filtroAcessoRelatorios";
import { cadastrarRelatorio, ErroCadastroRelatorio, resolverEmpresaRelatorio } from "../../../casosDeUso/relatorio/cadastrarRelatorio";
import {
  agregarPastasDeRelatorios,
  ordenarRelatorios,
  relatorioBateFiltros,
} from "../../../casosDeUso/relatorio/filtrarRelatorios";
import {
  gerarTokenCompartilhamento,
  idPacoteCompartilhamento,
  idPacoteSemanal,
  obterOuCriarCompartilhamento,
  revogarCompartilhamento,
  rotuloClienteRelatorio,
  urlPublicaCompartilhamento,
  urlPublicaPacote,
} from "../../../casosDeUso/relatorio/compartilharRelatorio";
import { notificarCriacaoRelatorio } from "../../../casosDeUso/relatorio/notificarRelatorio";
import { mesclarPastasAgregadas, normalizarTipoControlePasta } from "../../../casosDeUso/relatorio/pastasRelatorios";
import {
  agregarRelatoriosSemanais,
  montarSemanasRelatorios,
} from "../../../casosDeUso/relatorio/semanaisRelatorios";
import { montarDiasRelatorios } from "../../../casosDeUso/relatorio/diariosRelatorios";
import { comFotosAssinadas } from "../../../casosDeUso/relatorio/serializarRelatorio";
import {
  filtrarRelatoriosAtivos,
  marcarExclusaoStandby,
  relatorioExcluido,
} from "../../../casosDeUso/relatorio/exclusaoRelatorio";
import {
  gerarTokenResetSenha,
  montarEmailRedefinirSenha,
  urlRedefinirSenha,
} from "../../../casosDeUso/acesso/redefinirSenha";
import { obterJwtAlgorithm, obterJwtSecret } from "../../../helpers/env";
import { normalizarLote } from "../../../helpers/texto";
import { tokenHash } from "../../../helpers/token";
import * as repo from "../../dynamodb/repositorio";
import type {
  CadastroGlobalDoc,
  ClienteDoc,
  EmpresaDoc,
  FuncionarioDoc,
  PacoteCompartilhamentoDoc,
  RelatorioDoc,
  UsuarioDoc,
} from "../../dynamodb/tipos";
import { assinarUrlObjeto, gerarUrlUploadFoto } from "../../services/s3Servico";
import {
  baixarEstoqueCarregamento,
  ehCarregamento,
  estornarEstoqueCarregamento,
} from "../../services/estoqueServico";
import { enviarEmail } from "../../services/sesServico";
import { autenticarJwt } from "./middlewares/autenticarJwt";
import { atualizarRelatorioSchema, cadastroGlobalSchema, cadastroSchema, clientesSchema, empresaSchema, esqueciSenhaSchema, funcionariosSchema, loginSchema, redefinirSenhaSchema, refreshTokenSchema, relatorioSchema, uploadFotoSchema, validarUsuarioSchema } from "./schemas";

const rolesEscrita = new Set(["admin", "funcionario"]);

const perfilUsuario = (usuario: UsuarioDoc) => {
  const empresas = normalizarEmpresasPerfil(usuario);
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    role: usuario.role || "admin",
    status: usuario.status || "ativo",
    empresas,
    empresa: empresas[0] || "",
    tiposControle: normalizarTiposControle(usuario),
  };
};

const usuarioPublico = (usuario: UsuarioDoc) => {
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
};

const empresaPublica = (empresa: EmpresaDoc) => {
  const { id, nome, unidades, areasSetores, notificacoesEmail, createdAt, updatedAt } = empresa;
  return {
    id,
    nome,
    unidades: unidades || [],
    areasSetores: areasSetores || [],
    notificacoesEmail: notificacoesEmail || {},
    createdAt,
    updatedAt,
  };
};

const funcionarioPublico = (funcionario: FuncionarioDoc) => {
  const { id, nome, ativo, createdAt, updatedAt } = funcionario;
  return { id, nome, ativo, createdAt, updatedAt };
};

const clientePublico = (cliente: ClienteDoc) => {
  const { id, nome, ativo, createdAt, updatedAt } = cliente;
  return { id, nome, ativo, createdAt, updatedAt };
};

const limparLista = (itens: string[]) => [...new Set(itens.map(item => item.trim()).filter(Boolean))];
const cadastroGlobalId = "global";
const paginaPadrao = 1;
const limitePadraoRelatorios = 20;
const limiteMaximoRelatorios = 100;
const accessTokenDuracao = "8h";
const refreshTokenDias = 30;

function asDate(value: unknown): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function criarRotas(app: Express) {
  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.get("/imagens/proxy", async (req, res) => {
    const valorUrl = typeof req.query.url === "string" ? req.query.url : "";
    const bucket = process.env.AWS_S3_BUCKET || "";
    const region = process.env.AWS_S3_REGION || "us-east-1";
    let url: URL;
    try { url = new URL(valorUrl); } catch { return res.status(400).json({ mensagem: "URL de imagem inválida." }); }

    const hostPermitido = `${bucket}.s3.${region}.amazonaws.com`;
    if (!bucket || url.protocol !== "https:" || url.hostname !== hostPermitido || !url.pathname.startsWith("/fumigacao/")) {
      return res.status(400).json({ mensagem: "A imagem deve pertencer ao bucket autorizado." });
    }

    const chave = decodeURIComponent(url.pathname.slice(1));
    const urlLeitura = url.search ? url.toString() : await assinarUrlObjeto(chave);
    if (!urlLeitura) return res.status(503).json({ mensagem: "Armazenamento de imagens indisponível." });
    const upstream = await fetch(urlLeitura, { redirect: "error" });
    if (!upstream.ok) return res.status(upstream.status === 404 ? 404 : 502).json({ mensagem: "Não foi possível obter a imagem." });
    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return res.status(400).json({ mensagem: "O conteúdo obtido não é uma imagem." });
    const tamanhoInformado = Number(upstream.headers.get("content-length") || 0);
    if (tamanhoInformado > 10 * 1024 * 1024) return res.status(413).json({ mensagem: "Imagem maior que 10 MB." });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (!buffer.length || buffer.length > 10 * 1024 * 1024) return res.status(413).json({ mensagem: "Imagem vazia ou maior que 10 MB." });

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(buffer);
  });

  app.post("/auth/cadastro", async (req, res) => {
    const parsed = cadastroSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Dados inválidos.", erros: z.flattenError(parsed.error).fieldErrors });

    const email = parsed.data.email.toLowerCase();
    if (await repo.getUsuarioByEmail(email)) return res.status(409).json({ mensagem: "E-mail já cadastrado." });
    const primeiroUsuario = (await repo.contarPorTipo("usuario")) === 0;

    const usuario = await repo.putUsuario({
      id: uuid(),
      nome: parsed.data.nome,
      email,
      senhaHash: await bcrypt.hash(parsed.data.senha, 12),
      empresa: "",
      empresas: [],
      tiposControle: [],
      role: primeiroUsuario ? "admin" : "leitor",
      status: primeiroUsuario ? "ativo" : "pendente",
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
    });

    res.status(201).json({
      ...usuarioPublico(usuario),
      mensagem: primeiroUsuario
        ? "Primeiro usuário criado como admin."
        : "Cadastro recebido. Aguarde um admin validar seu acesso.",
    });
  });

  app.post("/auth/login", async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "E-mail e senha são obrigatórios." });

    const usuario = await repo.getUsuarioByEmail(parsed.data.email.toLowerCase());
    if (!usuario || !(await bcrypt.compare(parsed.data.senha, usuario.senhaHash))) {
      return res.status(401).json({ mensagem: "E-mail ou senha inválidos." });
    }
    const perfil = perfilUsuario(usuario);
    if (perfil.status !== "ativo") {
      return res.status(403).json({ mensagem: "Cadastro aguardando validação de um admin." });
    }

    const tokens = await gerarTokensSessao(usuario);
    res.json({ ...tokens, usuario: usuarioPublico(usuario) });
  });

  app.post("/auth/refresh", async (req, res) => {
    const parsed = refreshTokenSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Refresh token inválido." });

    const usuario = await repo.getUsuarioByRefreshHash(tokenHash(parsed.data.refreshToken));
    if (!usuario) return res.status(401).json({ mensagem: "Sessão inválida ou expirada." });

    if (perfilUsuario(usuario).status !== "ativo") {
      return res.status(403).json({ mensagem: "Cadastro aguardando validação de um admin." });
    }

    const tokens = await gerarTokensSessao(usuario);
    res.json({ ...tokens, usuario: usuarioPublico(usuario) });
  });

  app.post("/auth/logout", async (req, res) => {
    const parsed = refreshTokenSchema.safeParse(req.body);
    if (parsed.success) {
      await repo.clearRefreshByHash(tokenHash(parsed.data.refreshToken));
    }
    res.status(204).send();
  });

  app.post("/auth/esqueci-senha", async (req, res) => {
    const parsed = esqueciSenhaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ mensagem: "Informe um e-mail válido." });
    }

    const email = parsed.data.email.toLowerCase();
    const usuario = await repo.getUsuarioByEmail(email);
    // Resposta genérica para não revelar se o e-mail existe.
    const mensagem = "Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.";

    if (usuario && perfilUsuario(usuario).status === "ativo") {
      const reset = gerarTokenResetSenha();
      await repo.putUsuario({
        ...usuario,
        resetSenhaHash: reset.hash,
        resetSenhaExpiraEm: reset.expiraEm,
      });
      const link = urlRedefinirSenha(reset.token);
      const conteudo = montarEmailRedefinirSenha(usuario.nome || "", link);
      try {
        await enviarEmail({
          para: [usuario.email],
          assunto: conteudo.assunto,
          html: conteudo.html,
          texto: conteudo.texto,
        });
      } catch (err) {
        console.error("Falha ao enviar e-mail de redefinição:", err);
        return res.status(502).json({ mensagem: "Não foi possível enviar o e-mail agora. Tente novamente." });
      }
    }

    res.json({ mensagem });
  });

  app.post("/auth/redefinir-senha", async (req, res) => {
    const parsed = redefinirSenhaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ mensagem: "Token e nova senha (mín. 8 caracteres) são obrigatórios." });
    }

    const usuario = await repo.getUsuarioByResetHash(tokenHash(parsed.data.token));
    if (!usuario) {
      return res.status(400).json({ mensagem: "Link inválido ou expirado. Solicite uma nova redefinição." });
    }

    await repo.putUsuario({
      ...usuario,
      senhaHash: await bcrypt.hash(parsed.data.senha, 12),
      resetSenhaHash: "",
      resetSenhaExpiraEm: null,
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
    });

    res.json({ mensagem: "Senha atualizada. Você já pode entrar." });
  });

  app.get("/usuarios", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const usuarios = (await repo.listByTipo<UsuarioDoc>("usuario"))
      .sort((a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime());
    res.json({ itens: usuarios.map(usuarioPublico) });
  });

  app.get("/usuarios/pendentes", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const usuarios = (await repo.listByTipo<UsuarioDoc>("usuario"))
      .filter((item) => item.status === "pendente")
      .sort((a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime());
    res.json({ itens: usuarios.map(usuarioPublico) });
  });

  app.patch("/usuarios/:id/validar", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = validarUsuarioSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Informe empresa e perfil válidos.", erros: z.flattenError(parsed.error).fieldErrors });
    const empresas = normalizarEmpresasValidacao(parsed.data);
    const tiposControle = normalizarTiposControle({ tiposControle: parsed.data.tiposControle });
    if (parsed.data.role === "leitor" && !empresas.length) {
      return res.status(400).json({ mensagem: "Usuários com permissão de leitura devem estar vinculados a pelo menos uma empresa." });
    }

    const atual = await repo.getById<UsuarioDoc>("usuario", String(req.params.id));
    if (!atual) return res.status(404).json({ mensagem: "Usuário não encontrado." });

    const usuario = await repo.putUsuario({
      ...atual,
      empresa: empresas[0] || "",
      empresas,
      tiposControle,
      role: parsed.data.role,
      status: "ativo",
      validadoPor: admin.id,
      validadoEm: new Date().toISOString(),
    });

    res.json({ usuario: usuarioPublico(usuario) });
  });

  app.delete("/usuarios/:id", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    if (admin.id === req.params.id) {
      return res.status(400).json({ mensagem: "Você não pode excluir o próprio usuário." });
    }

    const usuario = await repo.getById<UsuarioDoc>("usuario", String(req.params.id));
    if (!usuario) return res.status(404).json({ mensagem: "Usuário não encontrado." });

    await repo.deleteById("usuario", usuario.id);
    res.json({
      mensagem: usuario.status === "pendente"
        ? "Cadastro recusado e usuário excluído."
        : "Usuário excluído.",
      id: req.params.id,
    });
  });

  app.get("/empresas", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const perfil = perfilUsuario(usuario);
    const empresas = (await repo.listByTipo<EmpresaDoc>("empresa"))
      .filter((empresa) => empresaVisivelPara(perfil, empresa.nome))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    res.json({ itens: empresas.map(empresaPublica) });
  });

  app.post("/empresas", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = empresaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os dados da empresa.", erros: z.flattenError(parsed.error).fieldErrors });
    if (await repo.empresaExistePorNome(parsed.data.nome.trim())) {
      return res.status(409).json({ mensagem: "Empresa já cadastrada." });
    }

    const empresa = await repo.putEmpresa(normalizarEmpresaPayload(parsed.data));
    res.status(201).json({ empresa: empresaPublica(empresa) });
  });

  app.put("/empresas/:id", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = empresaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os dados da empresa.", erros: z.flattenError(parsed.error).fieldErrors });
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    const atual = await repo.getById<EmpresaDoc>("empresa", id);
    if (!atual) return res.status(404).json({ mensagem: "Empresa não encontrada." });

    const empresa = await repo.putEmpresa({
      ...atual,
      ...normalizarEmpresaPayload(parsed.data, id),
    });
    res.json({ empresa: empresaPublica(empresa) });
  });

  app.get("/cadastros-globais", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    res.json({ cadastro: await obterCadastroGlobal() });
  });

  app.put("/cadastros-globais", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = cadastroGlobalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os cadastros globais.", erros: z.flattenError(parsed.error).fieldErrors });

    const cadastro = await repo.putCadastroGlobal(normalizarCadastroGlobalPayload(parsed.data));
    res.json({ cadastro });
  });

  app.get("/funcionarios", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const funcionarios = (await repo.listByTipo<FuncionarioDoc>("funcionario"))
      .filter((item) => item.ativo !== false)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    res.json({ itens: funcionarios.map(funcionarioPublico) });
  });

  app.put("/funcionarios", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = funcionariosSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os funcionários.", erros: z.flattenError(parsed.error).fieldErrors });

    const nomes = limparLista(parsed.data.funcionarios);
    const funcionarios = await repo.sincronizarListaPorNome("funcionario", nomes) as FuncionarioDoc[];
    res.json({ itens: funcionarios.map(funcionarioPublico) });
  });

  app.get("/clientes", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const clientes = (await repo.listByTipo<ClienteDoc>("cliente"))
      .filter((item) => item.ativo !== false)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    res.json({ itens: clientes.map(clientePublico) });
  });

  app.put("/clientes", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const parsed = clientesSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os clientes.", erros: z.flattenError(parsed.error).fieldErrors });

    const nomes = limparLista(parsed.data.clientes);
    const clientes = await repo.sincronizarListaPorNome("cliente", nomes) as ClienteDoc[];
    res.json({ itens: clientes.map(clientePublico) });
  });

  app.post("/uploads/url", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const parsed = uploadFotoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Foto inválida. Use JPG, PNG ou WebP de até 10 MB." });

    const url = await gerarUrlUploadFoto({
      usuarioId: req.usuarioId!,
      nome: parsed.data.nome,
      contentType: parsed.data.contentType,
      chaveId: uuid(),
    });

    if (!url) return res.status(503).json({ mensagem: "Bucket S3 não configurado." });
    res.json(url);
  });

  app.post("/relatorios", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const parsed = relatorioSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os dados do relatório.", erros: z.flattenError(parsed.error).fieldErrors });

    if (parsed.data.fotos.some(foto => !foto.chave.startsWith(`fumigacao/${req.usuarioId}/`))) {
      return res.status(400).json({ mensagem: "Uma ou mais evidências não pertencem a este usuário." });
    }

    try {
      const relatorio = await cadastrarRelatorio(perfilUsuario(usuario), parsed.data);
      if (ehCarregamento(relatorio.tipoControle || "")) {
        try {
          await baixarEstoqueCarregamento({
            relatorioId: relatorio.id,
            produto: relatorio.produto || "",
            lotesQuantidades: relatorio.lotesQuantidades || [],
            usuarioId: perfilUsuario(usuario).id,
            usuarioNome: perfilUsuario(usuario).nome,
          });
        } catch (estoqueError: any) {
          await repo.deleteById("relatorio", relatorio.id);
          return res.status(estoqueError.status || 502).json({
            mensagem: estoqueError.message || "Não foi possível dar baixa no estoque.",
          });
        }
      }
      try {
        const empresas = await repo.listByTipo<EmpresaDoc>("empresa");
        await notificarCriacaoRelatorio(relatorio, empresas);
      } catch (emailError) {
        console.error("Falha ao notificar criação de relatório por e-mail:", emailError);
      }
      res.status(201).json(await comFotosAssinadas(relatorio));
    } catch (error) {
      if (error instanceof ErroCadastroRelatorio) return res.status(error.status).json({ mensagem: error.message });
      throw error;
    }
  });

  app.get("/estoque/disponivel", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const base = (process.env.ESTOQUE_API_URL || "").replace(/\/$/, "");
    const serviceKey = process.env.ESTOQUE_SERVICE_KEY || "";
    if (!base || !serviceKey) {
      return res.json({ itens: [], mensagem: "Integração de estoque não configurada." });
    }

    const params = new URLSearchParams();
    params.set("status", "disponivel");
    if (typeof req.query.lote === "string" && req.query.lote.trim()) {
      params.set("lote", req.query.lote.trim());
    }

    try {
      const authHeader = req.headers.authorization || "";
      const response = await fetch(`${base}/estoque?${params.toString()}`, {
        headers: { Authorization: authHeader },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return res.status(response.status).json({
          mensagem: data.mensagem || "Falha ao consultar estoque.",
        });
      }
      res.json(data);
    } catch (error) {
      console.error(error);
      res.status(502).json({ mensagem: "Estoque indisponível no momento." });
    }
  });

  app.get("/relatorios", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const filtrados = await carregarRelatoriosFiltrados(usuario, req);
    const ordenar = req.query.ordenar === "criados" ? "criados" : "tratamento";
    const ordenados = ordenarRelatorios(filtrados, ordenar);
    const paginacao = obterPaginacao(req);
    const total = ordenados.length;
    const totalPaginas = Math.ceil(total / paginacao.limite) || 1;
    const inicio = (paginacao.pagina - 1) * paginacao.limite;
    const itens = ordenados.slice(inicio, inicio + paginacao.limite);

    res.json({
      itens: await Promise.all(itens.map((item) => comFotosAssinadas(item))),
      paginacao: {
        pagina: paginacao.pagina,
        limite: paginacao.limite,
        total,
        totalPaginas,
        temProximaPagina: paginacao.pagina < totalPaginas,
        temPaginaAnterior: paginacao.pagina > 1,
      },
    });
  });

  app.get("/relatorios/pastas", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const filtrados = await carregarRelatoriosFiltrados(usuario, req);
    const pastas = mesclarPastasAgregadas(agregarPastasDeRelatorios(filtrados));

    res.json({
      pastas: await Promise.all(
        pastas.map(async (pasta) => ({
          tipoControle: pasta.tipoControle,
          total: pasta.total,
          latestDate: pasta.latestDate,
          cover: (pasta.coverChave && await assinarUrlObjeto(pasta.coverChave)) || pasta.coverUrl || "",
        })),
      ),
    });
  });

  app.get("/relatorios/semanais", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const filtrados = await carregarRelatoriosFiltrados(usuario, req);
    const semanas = montarSemanasRelatorios(agregarRelatoriosSemanais(filtrados));
    res.json({ semanas });
  });

  app.get("/relatorios/diarios", autenticarJwt, async (req, res) => {
    const usuario = await exigirUsuarioAtivo(req, res);
    if (!usuario) return;

    const tipoInformado = typeof req.query.tipoControle === "string" ? req.query.tipoControle.trim() : "";
    const tipoControle = tipoInformado || "Carregamento";
    req.query.tipoControle = tipoControle;
    const filtrados = await carregarRelatoriosFiltrados(usuario, req);
    const dias = montarDiasRelatorios(filtrados);
    const total = dias.reduce((sum, dia) => sum + dia.total, 0);
    res.json({ dias, total, tipoControle });
  });

  app.post("/relatorios/semanais/compartilhar", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const weekKey = String(req.body?.weekKey || "").trim();
    const inicio = String(req.body?.inicio || "").trim();
    const fim = String(req.body?.fim || "").trim();
    const tipoControleRaw = String(req.body?.tipoControle || "").trim();
    const tipoControle = tipoControleRaw ? normalizarTipoControlePasta(tipoControleRaw) : "";
    const cliente = String(req.body?.cliente || "").trim();
    const idsBrutos = Array.isArray(req.body?.relatorioIds) ? req.body.relatorioIds : [];
    const relatorioIds: string[] = [...new Set(
      (idsBrutos as unknown[])
        .map((id) => String(id || "").trim())
        .filter((id) => id.length > 0),
    )];

    if (!weekKey || (!tipoControle && !cliente) || !relatorioIds.length) {
      return res.status(400).json({
        mensagem: "Informe a semana/dia, o tipo ou o cliente, e os relatórios do pacote.",
      });
    }

    const perfil = perfilUsuario(usuario);
    const visiveis: RelatorioDoc[] = [];
    for (const relatorioId of relatorioIds) {
      const item = await repo.getById<RelatorioDoc>("relatorio", relatorioId);
      if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfil, item)) continue;
      if (tipoControle && normalizarTipoControlePasta(item.tipoControle) !== tipoControle) continue;
      if (cliente && rotuloClienteRelatorio(item) !== cliente) continue;
      visiveis.push(item);
    }
    if (!visiveis.length) {
      return res.status(404).json({ mensagem: "Nenhum relatório válido para montar o pacote." });
    }

    const idsFinais: string[] = [];
    for (const item of visiveis) {
      const { compartilhamento, criado } = obterOuCriarCompartilhamento(item);
      if (criado) {
        await repo.putRelatorio({ ...item, compartilhamento });
      }
      idsFinais.push(item.id);
    }

    const pacoteId = idPacoteCompartilhamento(weekKey, { tipoControle, cliente });
    const existente = await repo.getById<PacoteCompartilhamentoDoc>("pacote_compartilhamento", pacoteId);
    let token = existente?.ativo && existente.token ? existente.token : "";
    let tokenHashValue = existente?.ativo && existente.tokenHash ? existente.tokenHash : "";
    if (!token || !tokenHashValue) {
      const gerado = gerarTokenCompartilhamento();
      token = gerado.token;
      tokenHashValue = gerado.compartilhamento.tokenHash || tokenHash(token);
    }

    const pacote: PacoteCompartilhamentoDoc = {
      id: pacoteId,
      weekKey,
      inicio: inicio || existente?.inicio || "",
      fim: fim || existente?.fim || "",
      tipoControle: tipoControle || existente?.tipoControle || "",
      cliente: cliente || existente?.cliente || "",
      relatorioIds: idsFinais,
      token,
      tokenHash: tokenHashValue,
      ativo: true,
      criadoEm: existente?.criadoEm || new Date().toISOString(),
      criadoPor: perfil.id,
      createdAt: existente?.createdAt,
    };
    await repo.putPacoteCompartilhamento(pacote);

    const url = urlPublicaPacote(token) || `http://localhost:5173/pacote/${token}`;
    res.json({
      url,
      weekKey,
      inicio: pacote.inicio,
      fim: pacote.fim,
      tipoControle: pacote.tipoControle,
      cliente: pacote.cliente || "",
      total: idsFinais.length,
    });
  });

  app.delete("/relatorios/semanais/compartilhar", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const weekKey = String(req.body?.weekKey || req.query.weekKey || "").trim();
    const tipoControleRaw = String(req.body?.tipoControle || req.query.tipoControle || "").trim();
    const tipoControle = tipoControleRaw ? normalizarTipoControlePasta(tipoControleRaw) : "";
    const cliente = String(req.body?.cliente || req.query.cliente || "").trim();
    if (!weekKey || (!tipoControle && !cliente)) {
      return res.status(400).json({ mensagem: "Informe a semana/dia e o tipo ou o cliente do pacote." });
    }

    const pacoteId = idPacoteCompartilhamento(weekKey, { tipoControle, cliente });
    const existente = await repo.getById<PacoteCompartilhamentoDoc>("pacote_compartilhamento", pacoteId)
      || (tipoControle && !cliente
        ? await repo.getById<PacoteCompartilhamentoDoc>("pacote_compartilhamento", idPacoteSemanal(weekKey, tipoControle))
        : null);
    if (!existente) {
      return res.status(404).json({ mensagem: "Pacote não encontrado." });
    }

    await repo.putPacoteCompartilhamento({
      ...existente,
      ativo: false,
    });
    res.status(204).send();
  });

  app.get("/relatorios/:id", autenticarJwt, async (req, res) => {
    const item = await buscarRelatorioUsuario(req, res);
    if (!item) return;
    res.json(await comFotosAssinadas(item, { incluirLinkCompartilhamento: true }));
  });

  app.patch("/relatorios/:id", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const item = await repo.getById<RelatorioDoc>("relatorio", String(req.params.id));
    if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfilUsuario(admin), item)) {
      return res.status(404).json({ mensagem: "Relatório não encontrado." });
    }

    const parsed = atualizarRelatorioSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ mensagem: "Revise os dados do relatório.", erros: z.flattenError(parsed.error).fieldErrors });

    const update: Partial<RelatorioDoc> = {};
    const data = parsed.data;
    const camposTexto = [
      "cliente",
      "produto",
      "quantidade",
      "placaVeiculo",
      "formularioTitulo",
      "unidadeCliente",
      "areaSetor",
      "tipoControle",
      "numeroOs",
      "realizadoPor",
    ] as const;

    if (data.empresa !== undefined) {
      const empresa = resolverEmpresaRelatorio(perfilUsuario(admin), data.empresa);
      if (!empresa) return res.status(400).json({ mensagem: "Informe uma empresa permitida para o relatório." });
      update.empresa = empresa;
    }
    for (const campo of camposTexto) {
      if (data[campo] !== undefined) update[campo] = data[campo]?.trim() || "";
    }
    if (data.dataTratamento !== undefined) update.dataTratamento = new Date(data.dataTratamento).toISOString();
    if (data.dataInicio !== undefined) update.dataInicio = data.dataInicio ? new Date(data.dataInicio).toISOString() : null;
    if (data.dataFim !== undefined) update.dataFim = data.dataFim ? new Date(data.dataFim).toISOString() : null;
    const dataInicioFinal = asDate(update.dataInicio !== undefined ? update.dataInicio : item.dataInicio);
    const dataFimFinal = asDate(update.dataFim !== undefined ? update.dataFim : item.dataFim);
    if (dataInicioFinal && dataFimFinal && dataFimFinal < dataInicioFinal) {
      return res.status(400).json({ mensagem: "A data de fim não pode ser anterior à data de início." });
    }
    if (data.lotesQuantidades !== undefined) {
      update.lotesQuantidades = data.lotesQuantidades.map((linha) => ({
        lote: normalizarLote(linha.lote),
        quantidade: linha.quantidade.trim(),
      }));
    }
    if (data.lotes !== undefined || data.lotesQuantidades !== undefined || data.numeroOs !== undefined) {
      const lotesBase = data.lotes !== undefined
        ? data.lotes
        : data.lotesQuantidades !== undefined
          ? []
          : item.lotes || [];
      update.lotes = [
        ...new Set([
          ...lotesBase,
          ...((update.lotesQuantidades || item.lotesQuantidades || []).map((linha) => linha.lote)),
          update.numeroOs || item.numeroOs || "",
        ].map(normalizarLote).filter(Boolean)),
      ];
    }
    if (data.dados !== undefined) update.dados = data.dados;
    if (data.fotos !== undefined) {
      const fotosExistentes = new Set((item.fotos || []).map((foto) => foto.chave));
      const fotosInvalidas = data.fotos.filter((foto) =>
        !fotosExistentes.has(foto.chave) && !foto.chave.startsWith(`fumigacao/${req.usuarioId}/`),
      );
      if (fotosInvalidas.length) {
        return res.status(400).json({ mensagem: "Uma ou mais evidências não pertencem a este relatório ou usuário." });
      }
      update.fotos = data.fotos;
    }

    const salvo = await repo.putRelatorio({ ...item, ...update });

    const tipoFinal = update.tipoControle !== undefined ? update.tipoControle : salvo.tipoControle;
    if (ehCarregamento(tipoFinal || "") && (data.lotesQuantidades !== undefined || data.produto !== undefined)) {
      try {
        await baixarEstoqueCarregamento({
          relatorioId: salvo.id,
          produto: salvo.produto || "",
          lotesQuantidades: salvo.lotesQuantidades || [],
          usuarioId: perfilUsuario(admin).id,
          usuarioNome: perfilUsuario(admin).nome,
        });
      } catch (estoqueError: any) {
        return res.status(estoqueError.status || 502).json({
          mensagem: estoqueError.message || "Relatório salvo, mas a baixa de estoque falhou.",
          relatorio: await comFotosAssinadas(salvo),
        });
      }
    }

    res.json(await comFotosAssinadas(salvo));
  });

  app.delete("/relatorios/:id", autenticarJwt, async (req, res) => {
    const admin = await exigirAdmin(req, res);
    if (!admin) return;

    const item = await repo.getById<RelatorioDoc>("relatorio", String(req.params.id));
    if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfilUsuario(admin), item)) {
      return res.status(404).json({ mensagem: "Relatório não encontrado." });
    }

    if (ehCarregamento(item.tipoControle || "")) {
      try {
        await estornarEstoqueCarregamento({
          relatorioId: item.id,
          usuarioId: perfilUsuario(admin).id,
          usuarioNome: perfilUsuario(admin).nome,
        });
      } catch (estoqueError: any) {
        return res.status(estoqueError.status || 502).json({
          mensagem: estoqueError.message || "Não foi possível estornar o estoque deste carregamento.",
        });
      }
    }

    const standby = marcarExclusaoStandby(item);
    await repo.putRelatorio(standby);
    res.json({
      mensagem: "Relatório movido para exclusão. Será removido definitivamente em 7 dias.",
      id: standby.id,
      excluidoEm: standby.excluidoEm,
      excluirApos: standby.excluirApos,
    });
  });

  app.post("/relatorios/:id/compartilhar", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const item = await buscarRelatorioUsuario(req, res);
    if (!item) return;

    const { token, compartilhamento, criado } = obterOuCriarCompartilhamento(item);
    if (criado) {
      await repo.putRelatorio({
        ...item,
        compartilhamento,
      });
    }

    const url = urlPublicaCompartilhamento(token)
      || `http://localhost:5173/compartilhado/${token}`;
    res.json({ url, reutilizado: !criado });
  });

  app.delete("/relatorios/:id/compartilhar", autenticarJwt, async (req, res) => {
    const usuario = await exigirEscrita(req, res);
    if (!usuario) return;

    const item = await repo.getById<RelatorioDoc>("relatorio", String(req.params.id));
    if (!item || !relatorioVisivelPara(perfilUsuario(usuario), item)) {
      return res.status(404).json({ mensagem: "Relatório não encontrado." });
    }

    await repo.putRelatorio({
      ...item,
      compartilhamento: revogarCompartilhamento(item),
    });
    res.status(204).send();
  });

  app.get("/publico/relatorios/:token", async (req, res) => {
    const item = await buscarRelatorioPublico(req, res);
    if (!item) return;
    res.json(await comFotosAssinadas(item));
  });

  app.get("/publico/pacotes/:token", async (req, res) => {
    const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
    const pacote = await repo.getPacoteByShareToken(tokenHash(String(token || "")));
    if (!pacote?.ativo) {
      return res.status(404).json({ mensagem: "Este pacote não existe ou foi revogado." });
    }

    const itens = [];
    for (const id of pacote.relatorioIds || []) {
      const relatorio = await repo.getById<RelatorioDoc>("relatorio", id);
      if (!relatorio || relatorioExcluido(relatorio)) continue;
      const { token: shareToken, compartilhamento, criado } = obterOuCriarCompartilhamento(relatorio);
      if (criado) {
        await repo.putRelatorio({ ...relatorio, compartilhamento });
      }
      const capaChave = relatorio.fotos?.[0]?.chave;
      const capaUrl = capaChave
        ? (await assinarUrlObjeto(capaChave)) || relatorio.fotos?.[0]?.url || ""
        : relatorio.fotos?.[0]?.url || "";
      itens.push({
        id: relatorio.id,
        numeroOs: relatorio.numeroOs || "",
        empresa: relatorio.empresa || "",
        cliente: relatorio.cliente || "",
        unidadeCliente: relatorio.unidadeCliente || "",
        dataTratamento: relatorio.dataTratamento || null,
        tipoControle: normalizarTipoControlePasta(relatorio.tipoControle),
        capa: capaUrl,
        url: urlPublicaCompartilhamento(shareToken)
          || `http://localhost:5173/compartilhado/${shareToken}`,
      });
    }

    const titulo = pacote.tipoControle
      || (pacote.cliente ? `Cliente: ${pacote.cliente}` : "Pacote de relatórios");
    res.json({
      weekKey: pacote.weekKey,
      inicio: pacote.inicio,
      fim: pacote.fim,
      tipoControle: pacote.tipoControle || titulo,
      cliente: pacote.cliente || "",
      titulo,
      total: itens.length,
      itens,
    });
  });
}

async function carregarRelatoriosFiltrados(usuario: UsuarioDoc, req: Request) {
  const lote = typeof req.query.lote === "string" ? normalizarLote(req.query.lote) : "";
  const dataOs = typeof req.query.dataOs === "string" ? chaveDataOsQuery(req.query.dataOs) : "";
  const tipoControle = typeof req.query.tipoControle === "string" ? req.query.tipoControle.trim() : "";
  const tiposControle = tipoControle
    ? (tipoControle === "Arm. Feromônio - Lepidópteros"
      ? [tipoControle, "Arm. Feromônio - Epdópterus"]
      : tipoControle === "Arm. Feromônio - Coleópteros"
        ? [tipoControle, "Arm. Feromônio - Coleopterus"]
        : [tipoControle])
    : undefined;

  const perfil = perfilUsuario(usuario);
  const todos = filtrarRelatoriosAtivos(await repo.listRelatorios());
  return todos.filter((item) =>
    relatorioVisivelPara(perfil, item)
    && relatorioBateFiltros(item, { lote, dataOs, tiposControle }),
  );
}

async function buscarRelatorioUsuario(req: Request, res: Response) {
  const usuario = await exigirUsuarioAtivo(req, res);
  if (!usuario) return null;

  const item = await repo.getById<RelatorioDoc>("relatorio", String(req.params.id));
  if (!item || relatorioExcluido(item) || !relatorioVisivelPara(perfilUsuario(usuario), item)) {
    res.status(404).json({ mensagem: "Relatório não encontrado." });
    return null;
  }
  return item;
}

function obterPaginacao(req: Request) {
  const pagina = normalizarInteiroQuery(req.query.pagina ?? req.query.page, paginaPadrao, 1);
  const limite = normalizarInteiroQuery(req.query.limite ?? req.query.limit, limitePadraoRelatorios, 1, limiteMaximoRelatorios);
  return { pagina, limite };
}

function normalizarInteiroQuery(valor: unknown, padrao: number, minimo: number, maximo?: number) {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const numero = typeof bruto === "string" ? Number(bruto) : Number.NaN;
  if (!Number.isInteger(numero) || numero < minimo) return padrao;
  return typeof maximo === "number" ? Math.min(numero, maximo) : numero;
}

async function gerarTokensSessao(usuario: UsuarioDoc) {
  const perfil = perfilUsuario(usuario);
  const token = jwt.sign(
    { id: perfil.id, email: perfil.email, nome: perfil.nome, role: perfil.role },
    obterJwtSecret(),
    { algorithm: obterJwtAlgorithm(), expiresIn: accessTokenDuracao },
  );
  const refreshToken = crypto.randomBytes(48).toString("base64url");
  const refreshTokenExpiraEm = new Date(Date.now() + refreshTokenDias * 24 * 60 * 60 * 1000);

  await repo.putUsuario({
    ...usuario,
    refreshTokenHash: tokenHash(refreshToken),
    refreshTokenExpiraEm: refreshTokenExpiraEm.toISOString(),
  });

  return { token, refreshToken, refreshTokenExpiraEm };
}

function chaveDataOsQuery(valor: string) {
  const match = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const [, ano, mes, dia] = match;
  return `${dia}${mes}${ano.slice(-2)}`;
}

async function usuarioAutenticado(req: Request, res: Response) {
  const usuario = await repo.getById<UsuarioDoc>("usuario", String(req.usuarioId || ""));
  if (!usuario) {
    res.status(401).json({ mensagem: "Sessão inválida ou expirada." });
    return null;
  }
  return usuario;
}

async function exigirUsuarioAtivo(req: Request, res: Response) {
  const usuario = await usuarioAutenticado(req, res);
  if (!usuario) return null;

  if (perfilUsuario(usuario).status !== "ativo") {
    res.status(403).json({ mensagem: "Cadastro aguardando validação de um admin." });
    return null;
  }
  return usuario;
}

async function exigirEscrita(req: Request, res: Response) {
  const usuario = await exigirUsuarioAtivo(req, res);
  if (!usuario) return null;

  if (!rolesEscrita.has(perfilUsuario(usuario).role)) {
    res.status(403).json({ mensagem: "Seu perfil possui apenas permissão de leitura." });
    return null;
  }
  return usuario;
}

async function exigirAdmin(req: Request, res: Response) {
  const usuario = await exigirUsuarioAtivo(req, res);
  if (!usuario) return null;

  if (perfilUsuario(usuario).role !== "admin") {
    res.status(403).json({ mensagem: "Apenas administradores podem executar esta ação." });
    return null;
  }
  return usuario;
}

function normalizarEmpresasValidacao(data: any) {
  const empresas = Array.isArray(data.empresas) ? data.empresas : data.empresa ? [data.empresa] : [];
  return limparLista(empresas);
}

function normalizarNotificacoesEmail(mapa: Record<string, string[]> | undefined) {
  const saida: Record<string, string[]> = {};
  for (const [tipo, emails] of Object.entries(mapa || {})) {
    const chave = String(tipo || "").trim();
    if (!chave) continue;
    const limpos = [...new Set((emails || []).map(email => String(email).trim().toLowerCase()).filter(Boolean))];
    if (limpos.length) saida[chave] = limpos;
  }
  return saida;
}

function normalizarEmpresaPayload(data: any, id = uuid()) {
  return {
    id,
    nome: data.nome.trim(),
    unidades: limparLista(data.unidades || []),
    areasSetores: limparLista(data.areasSetores || []),
    notificacoesEmail: normalizarNotificacoesEmail(data.notificacoesEmail),
  };
}

function normalizarCadastroGlobalPayload(data: any): CadastroGlobalDoc {
  return {
    id: cadastroGlobalId,
    assinaturas: (data.assinaturas || []).map((assinatura: any) => ({
      id: assinatura.id || uuid(),
      nome: assinatura.nome.trim(),
      cargo: assinatura.cargo?.trim() || "",
      url: assinatura.url,
      chave: assinatura.chave,
      contentType: assinatura.contentType,
    })),
  };
}

async function obterCadastroGlobal() {
  const cadastro = await repo.getById<CadastroGlobalDoc>("cadastro_global", cadastroGlobalId);
  return cadastro || { id: cadastroGlobalId, assinaturas: [] };
}

async function buscarRelatorioPublico(req: Request, res: Response) {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
  const item = await repo.getRelatorioByShareToken(tokenHash(token));
  if (!item) {
    res.status(404).json({ mensagem: "Este compartilhamento não existe ou foi revogado." });
    return null;
  }
  return item;
}
