import { NextFunction, Request, RequestHandler, Response } from "express";
import { RevogarCompartilhamentoRelatorio } from "../../../../../casosDeUso/relatorio/revogarCompartilhamentoRelatorio";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class RevogarCompartilhamentoRelatorioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: RevogarCompartilhamentoRelatorio,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: RevogarCompartilhamentoRelatorio, middlewares: RequestHandler[]) {
    return new RevogarCompartilhamentoRelatorioRota("/relatorios/:id/compartilhar", HttpMethod.DELETE, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        await this.casoDeUso.executar({ perfil: request.usuario!, id: String(request.params.id) });
        response.status(204).send();
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
