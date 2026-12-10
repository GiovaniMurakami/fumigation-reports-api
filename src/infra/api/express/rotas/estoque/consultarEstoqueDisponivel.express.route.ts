import { NextFunction, Request, RequestHandler, Response } from "express";
import { ConsultarEstoqueDisponivel } from "../../../../../casosDeUso/estoque/consultarEstoqueDisponivel";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { estoqueDisponivelQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ConsultarEstoqueDisponivelRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ConsultarEstoqueDisponivel,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ConsultarEstoqueDisponivel, middlewares: RequestHandler[]) {
    return new ConsultarEstoqueDisponivelRota("/estoque/disponivel", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const query = validarQuery(estoqueDisponivelQuerySchema, request.query, response);
        if (!query) return;

        response.json(await this.casoDeUso.executar({
          lote: query.lote,
          authorization: request.headers.authorization || "",
        }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
