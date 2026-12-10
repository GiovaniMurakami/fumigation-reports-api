import { NextFunction, Request, RequestHandler, Response } from "express";
import { CompartilharRelatorio } from "../../../../../casosDeUso/relatorio/compartilharRelatorio";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class CompartilharRelatorioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: CompartilharRelatorio,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: CompartilharRelatorio, middlewares: RequestHandler[]) {
    return new CompartilharRelatorioRota("/relatorios/:id/compartilhar", HttpMethod.POST, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, id: String(request.params.id) }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
