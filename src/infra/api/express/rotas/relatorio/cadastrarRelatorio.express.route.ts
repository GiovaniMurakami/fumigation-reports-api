import { NextFunction, Request, RequestHandler, Response } from "express";
import { CadastrarRelatorio } from "../../../../../casosDeUso/relatorio/cadastrarRelatorio";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { relatorioSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class CadastrarRelatorioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: CadastrarRelatorio,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: CadastrarRelatorio, middlewares: RequestHandler[]) {
    return new CadastrarRelatorioRota("/relatorios", HttpMethod.POST, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(relatorioSchema, request.body, response, {
          mensagem: "Revise os dados do relatório.",
          detalharErros: true,
        });
        if (!dados) return;

        response.status(201).json(await this.casoDeUso.executar({ perfil: request.usuario!, dados }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
