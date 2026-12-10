import { NextFunction, Request, RequestHandler, Response } from "express";
import { BuscarCadastroGlobal } from "../../../../../casosDeUso/cadastros/buscarCadastroGlobal";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class BuscarCadastroGlobalRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: BuscarCadastroGlobal,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: BuscarCadastroGlobal, middlewares: RequestHandler[]) {
    return new BuscarCadastroGlobalRota("/cadastros-globais", HttpMethod.GET, casoDeUso, middlewares);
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
