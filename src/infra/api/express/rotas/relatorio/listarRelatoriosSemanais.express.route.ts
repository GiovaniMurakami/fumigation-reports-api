import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarRelatoriosSemanais } from "../../../../../casosDeUso/relatorio/listarRelatoriosSemanais";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { filtrosRelatoriosQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ListarRelatoriosSemanaisRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarRelatoriosSemanais,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarRelatoriosSemanais, middlewares: RequestHandler[]) {
    return new ListarRelatoriosSemanaisRota("/relatorios/semanais", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const filtros = validarQuery(filtrosRelatoriosQuerySchema, request.query, response);
        if (!filtros) return;

        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, filtros }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
