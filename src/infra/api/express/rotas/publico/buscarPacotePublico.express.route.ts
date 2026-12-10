import { NextFunction, Request, Response } from "express";
import { BuscarPacotePublico } from "../../../../../casosDeUso/pacote/buscarPacotePublico";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class BuscarPacotePublicoRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: BuscarPacotePublico,
  ) {}

  public static criar(casoDeUso: BuscarPacotePublico) {
    return new BuscarPacotePublicoRota("/publico/pacotes/:token", HttpMethod.GET, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        response.json(await this.casoDeUso.executar({ token: String(request.params.token || "") }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
