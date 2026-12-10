import { Request, Response } from "express";
import { HttpMethod, Rotas } from "../rotas";

export class HealthRota implements Rotas {
  private constructor(
    private readonly caminho: string,
    private readonly metodo: HttpMethod,
  ) {}

  public static criar() {
    return new HealthRota("/health", HttpMethod.GET);
  }

  public getCaminho() { return this.caminho; }
  public getMetodo() { return this.metodo; }

  public getHandler() {
    return (_request: Request, response: Response) => {
      response.json({ status: "ok" });
    };
  }
}
