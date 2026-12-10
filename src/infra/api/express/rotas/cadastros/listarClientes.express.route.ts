import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarClientes } from "../../../../../casosDeUso/cadastros/listarClientes";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class ListarClientesRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarClientes,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarClientes, middlewares: RequestHandler[]) {
    return new ListarClientesRota("/clientes", HttpMethod.GET, casoDeUso, middlewares);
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
