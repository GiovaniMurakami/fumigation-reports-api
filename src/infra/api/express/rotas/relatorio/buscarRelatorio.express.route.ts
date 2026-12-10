import { NextFunction, Request, RequestHandler, Response } from "express";
import { BuscarRelatorio } from "../../../../../casosDeUso/relatorio/buscarRelatorio";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class BuscarRelatorioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: BuscarRelatorio,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: BuscarRelatorio, middlewares: RequestHandler[]) {
    return new BuscarRelatorioRota("/relatorios/:id", HttpMethod.GET, casoDeUso, middlewares);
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
