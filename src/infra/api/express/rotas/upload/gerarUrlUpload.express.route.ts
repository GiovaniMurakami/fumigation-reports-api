import { NextFunction, Request, RequestHandler, Response } from "express";
import { GerarUrlUpload } from "../../../../../casosDeUso/upload/gerarUrlUpload";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { uploadFotoSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class GerarUrlUploadRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: GerarUrlUpload,
    private readonly middlewares: RequestHandler[],
  ) {}

  public static criar(casoDeUso: GerarUrlUpload, middlewares: RequestHandler[]) {
    return new GerarUrlUploadRota("/uploads/url", HttpMethod.POST, casoDeUso, middlewares);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }
  public getMiddlewares() { return this.middlewares; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(uploadFotoSchema, request.body, response, {
          mensagem: "Foto inválida. Use JPG, PNG ou WebP de até 10 MB.",
        });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({
          usuarioId: request.usuarioId!,
          nome: dados.nome,
          contentType: dados.contentType,
          tamanho: dados.tamanho,
        }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
