import { NextFunction, Request, RequestHandler, Response } from "express";
import { CompartilharPacote } from "../../../../../casosDeUso/pacote/compartilharPacote";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { compartilharPacoteSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class CompartilharPacoteRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: CompartilharPacote,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: CompartilharPacote, middlewares: RequestHandler[]) {
    return new CompartilharPacoteRota("/relatorios/semanais/compartilhar", HttpMethod.POST, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(compartilharPacoteSchema, request.body, response);
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, dados }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
