import { NextFunction, Request, Response } from "express";
import { EncerrarSessao } from "../../../../../casosDeUso/auth/encerrarSessao";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { refreshTokenSchema } from "../../../../../helpers/validacao/schemas";
import { HttpMethod, Rotas } from "../rotas";

/** Sempre 204: refresh token ausente/inválido é ignorado. */
export class EncerrarSessaoRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: EncerrarSessao,
  ) {}

  public static criar(casoDeUso: EncerrarSessao) {
    return new EncerrarSessaoRota("/auth/logout", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const parsed = refreshTokenSchema.safeParse(request.body);
        await this.casoDeUso.executar({ refreshToken: parsed.success ? parsed.data.refreshToken : undefined });
        response.status(204).send();
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
