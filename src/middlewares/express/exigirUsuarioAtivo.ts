import { NextFunction, Request, RequestHandler, Response } from "express";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import type { Usuario } from "../../dominio/entidade/usuario";
import { perfilUsuario, usuarioAtivo } from "../../dominio/regras/acessoRelatorios";

/** Token emitido antes da última troca de senha (comparação em segundos, precisão do `iat`). */
export function tokenAnteriorATrocaDeSenha(usuario: Usuario, iat: number | undefined) {
  if (!usuario.senhaAlteradaEm) return false;
  const alteradaEm = Math.floor(new Date(usuario.senhaAlteradaEm).getTime() / 1000);
  if (!Number.isFinite(alteradaEm)) return false;
  return typeof iat !== "number" || iat < alteradaEm;
}

/** Carrega o usuário do token; exige cadastro validado e define `req.usuario`. */
export function criarExigirUsuarioAtivo(usuarioGateway: UsuarioGateway): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const usuario = await usuarioGateway.buscarPorId(String(req.usuarioId || ""));
      if (!usuario || tokenAnteriorATrocaDeSenha(usuario, req.tokenEmitidoEm)) {
        res.status(401).json({ mensagem: "Sessão inválida ou expirada." });
        return;
      }
      const perfil = perfilUsuario(usuario);
      if (!usuarioAtivo(perfil)) {
        res.status(403).json({ mensagem: "Cadastro aguardando validação de um admin." });
        return;
      }
      req.usuario = perfil;
      next();
    } catch (error) {
      next(error);
    }
  };
}
