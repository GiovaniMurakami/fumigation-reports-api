import type { Express } from "express";
import { criarCasosDeUso } from "./composicao/casos";
import { criarRepositorios, type Repositorios } from "./composicao/repositorios";
import { criarRotas } from "./composicao/rotas";
import { criarServicos, type Servicos } from "./composicao/servicos";
import { validarConfiguracaoRuntime } from "./helpers/env";
import { ApiExpress } from "./infra/api/express/api.express";
import { criarMiddlewaresAcesso } from "./middlewares/express/acesso";

export type DependenciasAplicacao = {
  repositorios?: Partial<Repositorios>;
  servicos?: Partial<Servicos>;
};

/** Composição da aplicação; gateways podem ser substituídos (ex.: testes). */
export function criarAplicacao(deps: DependenciasAplicacao = {}): Express {
  validarConfiguracaoRuntime();

  const repositorios = { ...criarRepositorios(), ...deps.repositorios };
  const servicos = { ...criarServicos(), ...deps.servicos };
  const casos = criarCasosDeUso(repositorios, servicos);
  const rotas = criarRotas(casos, criarMiddlewaresAcesso(repositorios.usuario));
  return ApiExpress.criar(rotas).retornarAplicacao();
}
