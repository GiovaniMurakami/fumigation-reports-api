import { NextFunction, Request, Response } from "express";
import { RenovarSessao } from "../../../../../casosDeUso/auth/renovarSessao";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { refreshTokenSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class RenovarSessaoRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: RenovarSessao,
  ) {}

  public static criar(casoDeUso: RenovarSessao) {
    return new RenovarSessaoRota("/auth/refresh", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(refreshTokenSchema, request.body, response, { mensagem: "Refresh token inválido." });
        if (!dados) return;

        response.json(await this.casoDeUso.executar(dados));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
