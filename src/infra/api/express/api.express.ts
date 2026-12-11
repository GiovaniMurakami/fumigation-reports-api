import cors from "cors";
import express, { Express, NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { obterCorsOrigin } from "../../../helpers/env";
import { Rotas } from "./rotas/rotas";

export class ApiExpress {
  private readonly app: Express;

  private constructor(rotas: Rotas[]) {
    this.app = express();
    this.adicionarMiddlewares();
    this.adicionarRotas(rotas);
    this.adicionarErroHandler();
  }

  public static criar(rotas: Rotas[]) {
    return new ApiExpress(rotas);
  }

  private adicionarMiddlewares() {
    this.app.disable("x-powered-by");
    // serverless-http já preenche o remoteAddress com o sourceIp do API Gateway; X-Forwarded-For é ignorado.
    this.app.set("trust proxy", false);
    this.app.use(helmet({ crossOriginResourcePolicy: false }));
    this.app.use(cors({ origin: obterCorsOrigin(), credentials: false }));
    this.app.use(express.json({ limit: "1mb" }));
  }

  /** A ordem importa: caminhos fixos (/relatorios/pastas etc.) precisam vir antes de /relatorios/:id. */
  private adicionarRotas(rotas: Rotas[]) {
    for (const rota of rotas) {
      const middlewares = rota.getMiddlewares ? rota.getMiddlewares() : [];
      this.app[rota.getMetodo()](rota.getCaminho(), ...middlewares, rota.getHandler());
    }
    this.app.use((_req: Request, res: Response) => {
      res.status(404).json({ mensagem: "Rota não encontrada." });
    });
  }

  private adicionarErroHandler() {
    this.app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      console.error(error);
      res.status(500).json({ mensagem: "Erro interno inesperado." });
    });
  }

  public retornarAplicacao(): Express {
    return this.app;
  }
}
