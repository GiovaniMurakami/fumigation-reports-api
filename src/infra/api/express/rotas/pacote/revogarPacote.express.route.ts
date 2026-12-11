import { NextFunction, Request, RequestHandler, Response } from "express";
import { RevogarPacote } from "../../../../../casosDeUso/pacote/revogarPacote";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { revogarPacoteSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class RevogarPacoteRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: RevogarPacote,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: RevogarPacote, middlewares: RequestHandler[]) {
    return new RevogarPacoteRota("/relatorios/semanais/compartilhar", HttpMethod.DELETE, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(revogarPacoteSchema, { corpo: request.body, query: request.query }, response);
        if (!dados) return;

        await this.casoDeUso.executar({ perfil: request.usuario!, dados });
        response.status(204).send();
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
