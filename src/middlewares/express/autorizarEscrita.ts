import { NextFunction, Request, Response } from "express";
import { podeEscrever } from "../../dominio/regras/acessoRelatorios";

/** Requer `exigirUsuarioAtivo` antes. */
export const autorizarEscrita = (req: Request, res: Response, next: NextFunction) => {
  if (!req.usuario || !podeEscrever(req.usuario)) {
    res.status(403).json({ mensagem: "Seu perfil possui apenas permissão de leitura." });
    return;
  }
  next();
};
