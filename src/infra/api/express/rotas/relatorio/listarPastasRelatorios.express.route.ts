import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarPastasRelatorios } from "../../../../../casosDeUso/relatorio/listarPastasRelatorios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { filtrosRelatoriosQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ListarPastasRelatoriosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarPastasRelatorios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarPastasRelatorios, middlewares: RequestHandler[]) {
    return new ListarPastasRelatoriosRota("/relatorios/pastas", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const filtros = validarQuery(filtrosRelatoriosQuerySchema, request.query, response);
        if (!filtros) return;

        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, filtros }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
