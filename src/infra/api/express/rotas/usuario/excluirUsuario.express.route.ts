import { NextFunction, Request, RequestHandler, Response } from "express";
import { ExcluirUsuario } from "../../../../../casosDeUso/usuario/excluirUsuario";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ExcluirUsuarioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ExcluirUsuario,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ExcluirUsuario, middlewares: RequestHandler[]) {
    return new ExcluirUsuarioRota("/usuarios/:id", HttpMethod.DELETE, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({ id: String(request.params.id), adminId: request.usuario!.id }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
