import { NextFunction, Request, RequestHandler, Response } from "express";
import { SalvarFuncionarios } from "../../../../../casosDeUso/cadastros/salvarFuncionarios";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { funcionariosSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class SalvarFuncionariosRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: SalvarFuncionarios,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: SalvarFuncionarios, middlewares: RequestHandler[]) {
    return new SalvarFuncionariosRota("/funcionarios", HttpMethod.PUT, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(funcionariosSchema, request.body, response, {
          mensagem: "Revise os funcionários.",
          detalharErros: true,
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ nomes: dados.funcionarios }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
