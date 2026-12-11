import { NextFunction, Request, Response } from "express";
import { CadastrarUsuario } from "../../../../../casosDeUso/auth/cadastrarUsuario";
import { ipCliente } from "../../../../../helpers/ipCliente";
import { tratarErroRota } from "../../../../../helpers/tratarErroRota";
import { cadastroSchema } from "../../../../../helpers/validacao/schemas";
import { validarBody } from "../../../../../helpers/validacao/validarBody";
import { HttpMethod, Rotas } from "../rotas";

export class CadastrarUsuarioRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
    private readonly casoDeUso: CadastrarUsuario,
  ) {}

  public static criar(casoDeUso: CadastrarUsuario) {
    return new CadastrarUsuarioRota("/auth/cadastro", HttpMethod.POST, casoDeUso);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
      try {
        const dados = validarBody(cadastroSchema, request.body, response, { mensagem: "Dados inválidos.", detalharErros: true });
        if (!dados) return;

        response.status(201).json(await this.casoDeUso.executar({ ...dados, ip: ipCliente(request) }));
      } catch (error) {
        tratarErroRota(error, response, next);
      }
    };
  }
}
