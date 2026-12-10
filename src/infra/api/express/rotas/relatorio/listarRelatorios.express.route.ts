import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarRelatorios } from "../../../../../casosDeUso/relatorio/listarRelatorios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { listarRelatoriosQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ListarRelatoriosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarRelatorios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarRelatorios, middlewares: RequestHandler[]) {
    return new ListarRelatoriosRota("/relatorios", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const query = validarQuery(listarRelatoriosQuerySchema, request.query, response);
        if (!query) return;

        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, ...query }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
