import { NextFunction, Request, Response } from "express";
import { LoginUsuario } from "../../../../../casosDeUso/auth/loginUsuario";
import { ipCliente } from "../../../../../helpers/ipCliente";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { loginSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class LoginUsuarioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: LoginUsuario,
  ) {}

  public static criar(casoDeUso: LoginUsuario) {
    return new LoginUsuarioRota("/auth/login", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(loginSchema, request.body, response, { mensagem: "E-mail e senha são obrigatórios." });
        if (!dados) return;

        response.json(await this.casoDeUso.executar({ ...dados, ip: ipCliente(request) }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
