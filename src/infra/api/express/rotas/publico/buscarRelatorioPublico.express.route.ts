import { NextFunction, Request, Response } from "express";
import { BuscarRelatorioPublico } from "../../../../../casosDeUso/relatorio/buscarRelatorioPublico";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { HttpMethod, Rotas } from "../rotas";

export class BuscarRelatorioPublicoRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: BuscarRelatorioPublico,
  ) {}

  public static criar(casoDeUso: BuscarRelatorioPublico) {
    return new BuscarRelatorioPublicoRota("/publico/relatorios/:token", HttpMethod.GET, casoDeUso);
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
