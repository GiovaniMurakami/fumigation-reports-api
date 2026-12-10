import { NextFunction, Request, RequestHandler, Response } from "express";
import { AtualizarRelatorio } from "../../../../../casosDeUso/relatorio/atualizarRelatorio";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class AtualizarRelatorioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: AtualizarRelatorio,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: AtualizarRelatorio, middlewares: RequestHandler[]) {
    return new AtualizarRelatorioRota("/relatorios/:id", HttpMethod.PATCH, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({
          perfil: request.usuario!,
          id: String(request.params.id),
          dados: request.body,
        }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
