import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarUsuariosPendentes } from "../../../../../casosDeUso/usuario/listarUsuariosPendentes";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ListarUsuariosPendentesRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarUsuariosPendentes,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarUsuariosPendentes, middlewares: RequestHandler[]) {
    return new ListarUsuariosPendentesRota("/usuarios/pendentes", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({ admin: request.usuario! }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
