import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarFuncionarios } from "../../../../../casosDeUso/cadastros/listarFuncionarios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ListarFuncionariosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarFuncionarios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarFuncionarios, middlewares: RequestHandler[]) {
    return new ListarFuncionariosRota("/funcionarios", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar());
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
