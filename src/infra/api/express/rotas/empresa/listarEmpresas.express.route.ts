import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarEmpresas } from "../../../../../casosDeUso/empresa/listarEmpresas";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ListarEmpresasRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarEmpresas,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarEmpresas, middlewares: RequestHandler[]) {
    return new ListarEmpresasRota("/empresas", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({ perfil: request.usuario! }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
