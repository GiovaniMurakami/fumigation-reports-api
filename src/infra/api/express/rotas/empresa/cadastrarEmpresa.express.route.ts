import { NextFunction, Request, RequestHandler, Response } from "express";
import { CadastrarEmpresa } from "../../../../../casosDeUso/empresa/cadastrarEmpresa";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { empresaSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class CadastrarEmpresaRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: CadastrarEmpresa,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: CadastrarEmpresa, middlewares: RequestHandler[]) {
    return new CadastrarEmpresaRota("/empresas", HttpMethod.POST, casoDeUso, middlewares);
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

        response.status(201).json(await this.casoDeUso.executar(dados));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
