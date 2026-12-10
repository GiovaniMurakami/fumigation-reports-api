import { NextFunction, Response } from "express";
import { ErroPersonalizado } from "./error/ErroPersonalizado";

/** Responde erros de negócio; o resto segue para o handler global (500). */
export function tratarErroRota(error: unknown, response: Response, next: NextFunction) {
  if (error instanceof ErroPersonalizado) {
    response.status(error.status).json(error.corpoResposta());
    return;
  }
  next(error);
}
