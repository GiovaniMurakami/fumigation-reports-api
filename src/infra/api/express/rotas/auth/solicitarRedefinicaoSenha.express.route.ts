import { NextFunction, Request, Response } from "express";
import { SolicitarRedefinicaoSenha } from "../../../../../casosDeUso/auth/solicitarRedefinicaoSenha";
import { ipCliente } from "../../../../../helpers/ipCliente";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { esqueciSenhaSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class SolicitarRedefinicaoSenhaRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: SolicitarRedefinicaoSenha,
  ) {}

  public static criar(casoDeUso: SolicitarRedefinicaoSenha) {
    return new SolicitarRedefinicaoSenhaRota("/auth/esqueci-senha", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(esqueciSenhaSchema, request.body, response, { mensagem: "Informe um e-mail válido." });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ ...dados, ip: ipCliente(request) }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
