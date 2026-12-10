import { NextFunction, Request, Response } from "express";
import { ehAdmin } from "../../dominio/regras/acessoRelatorios";

/** Requer `exigirUsuarioAtivo` antes. */
export const autorizarAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.usuario || !ehAdmin(req.usuario)) {
    res.status(403).json({ mensagem: "Apenas administradores podem executar esta ação." });
    return;
  }
  next();
};
