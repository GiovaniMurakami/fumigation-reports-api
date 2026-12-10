import { NextFunction, Request, Response } from "express";
import { RedefinirSenha } from "../../../../../casosDeUso/auth/redefinirSenha";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { redefinirSenhaSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class RedefinirSenhaRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: RedefinirSenha,
  ) {}

  public static criar(casoDeUso: RedefinirSenha) {
    return new RedefinirSenhaRota("/auth/redefinir-senha", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(redefinirSenhaSchema, request.body, response, { mensagem: "Token e nova senha (mín. 8 caracteres) são obrigatórios." });
        if (!dados) return;

        response.json(await this.casoDeUso.executar(dados));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
