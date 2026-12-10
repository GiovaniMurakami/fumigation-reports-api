import { NextFunction, Request, RequestHandler, Response } from "express";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { perfilUsuario, usuarioAtivo } from "../../dominio/regras/acessoRelatorios";

/** Carrega o usuário do token; exige cadastro validado e define `req.usuario`. */
export function criarExigirUsuarioAtivo(usuarioGateway: UsuarioGateway): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const usuario = await usuarioGateway.buscarPorId(String(req.usuarioId || ""));
      if (!usuario) {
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
