import { NextFunction, Request, RequestHandler, Response } from "express";
import { ListarRelatoriosDiarios } from "../../../../../casosDeUso/relatorio/listarRelatoriosDiarios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { diariosRelatoriosQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ListarRelatoriosDiariosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ListarRelatoriosDiarios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ListarRelatoriosDiarios, middlewares: RequestHandler[]) {
    return new ListarRelatoriosDiariosRota("/relatorios/diarios", HttpMethod.GET, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const filtros = validarQuery(diariosRelatoriosQuerySchema, request.query, response);
        if (!filtros) return;

        response.json(await this.casoDeUso.executar({ perfil: request.usuario!, filtros }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
