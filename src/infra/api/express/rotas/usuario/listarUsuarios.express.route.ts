import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarUsuarios } from "../../../../../casosDeUso/usuario/listarUsuarios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ListarUsuariosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarUsuarios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarUsuarios, middlewares: RequestHandler[]) {
    return new ListarUsuariosRota("/usuarios", HttpMethod.GET, casoDeUso, middlewares);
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
