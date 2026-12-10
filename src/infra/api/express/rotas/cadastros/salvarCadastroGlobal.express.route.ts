import { NextFunction, Request, RequestHandler, Response } from "express";
import { SalvarCadastroGlobal } from "../../../../../casosDeUso/cadastros/salvarCadastroGlobal";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { cadastroGlobalSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class SalvarCadastroGlobalRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: SalvarCadastroGlobal,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: SalvarCadastroGlobal, middlewares: RequestHandler[]) {
    return new SalvarCadastroGlobalRota("/cadastros-globais", HttpMethod.PUT, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(cadastroGlobalSchema, request.body, response, {
          mensagem: "Revise os cadastros globais.",
          detalharErros: true,
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar(dados));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
