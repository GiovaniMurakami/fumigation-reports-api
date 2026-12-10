import { NextFunction, Request, Response } from "express";
import { ObterImagemProxy } from "../../../../../casosDeUso/imagem/obterImagemProxy";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { imagemProxyQuerySchema } from "../../../../../helpers/validacao/schemas";
import { validarQuery } from "../../../../../helpers/validacao/validarQuery";
import { HttpMethod, Rotas } from "../rotas";

export class ObterImagemProxyRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly obterImagemProxy: ObterImagemProxy,
  ) {}

  public static criar(obterImagemProxy: ObterImagemProxy) {
    return new ObterImagemProxyRota("/imagens/proxy", HttpMethod.GET, obterImagemProxy);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const query = validarQuery(imagemProxyQuerySchema, request.query, response);
        if (!query) return;

        const { contentType, conteudo } = await this.obterImagemProxy.executar(query);
        response.setHeader("Content-Type", contentType);
        response.setHeader("Cache-Control", "private, max-age=300");
        response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        response.send(conteudo);
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
