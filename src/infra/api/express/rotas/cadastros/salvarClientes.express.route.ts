import { NextFunction, Request, RequestHandler, Response } from "express";
import { SalvarClientes } from "../../../../../casosDeUso/cadastros/salvarClientes";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { clientesSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class SalvarClientesRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: SalvarClientes,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: SalvarClientes, middlewares: RequestHandler[]) {
    return new SalvarClientesRota("/clientes", HttpMethod.PUT, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(clientesSchema, request.body, response, {
          mensagem: "Revise os clientes.",
          detalharErros: true,
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ nomes: dados.clientes }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
