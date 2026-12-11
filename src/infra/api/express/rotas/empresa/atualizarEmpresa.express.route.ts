import { NextFunction, Request, RequestHandler, Response } from "express";
import { AtualizarEmpresa } from "../../../../../casosDeUso/empresa/atualizarEmpresa";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { empresaSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class AtualizarEmpresaRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: AtualizarEmpresa,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: AtualizarEmpresa, middlewares: RequestHandler[]) {
    return new AtualizarEmpresaRota("/empresas/:id", HttpMethod.PUT, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(empresaSchema, request.body, response, {
          mensagem: "Revise os dados da empresa.",
          detalharErros: true,
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ id: String(request.params.id), dados, admin: request.usuario! }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
