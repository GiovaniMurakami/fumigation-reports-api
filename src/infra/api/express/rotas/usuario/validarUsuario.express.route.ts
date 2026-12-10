import { NextFunction, Request, RequestHandler, Response } from "express";
import { ValidarUsuario } from "../../../../../casosDeUso/usuario/validarUsuario";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { validarUsuarioSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class ValidarUsuarioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: ValidarUsuario,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: ValidarUsuario, middlewares: RequestHandler[]) {
    return new ValidarUsuarioRota("/usuarios/:id/validar", HttpMethod.PATCH, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(validarUsuarioSchema, request.body, response, {
          mensagem: "Informe empresa e perfil válidos.",
          detalharErros: true,
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ id: String(request.params.id), adminId: request.usuario!.id, dados }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
