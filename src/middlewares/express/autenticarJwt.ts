import { NextFunction, Request, Response } from "express";
import { verificarTokenAcesso } from "../../helpers/jwt";

export const autenticarJwt = (req: Request, res: Response, next: NextFunction) => {
  try {
    const raw = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    if (!raw) {
      res.status(401).json({ mensagem: "Autenticação necessária." });
      return;
    }
    const payload = verificarTokenAcesso(raw);
    req.usuarioId = payload.id;
    req.tokenEmitidoEm = payload.iat;
  } catch {
    res.status(401).json({ mensagem: "Sessão inválida ou expirada." });
    return;
  }
  next();
};
