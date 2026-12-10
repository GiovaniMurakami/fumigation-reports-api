import { RequestHandler } from "express";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { autenticarJwt } from "./autenticarJwt";
import { autorizarAdmin } from "./autorizarAdmin";
import { autorizarEscrita } from "./autorizarEscrita";
import { criarExigirUsuarioAtivo } from "./exigirUsuarioAtivo";

/** Cadeias de middlewares por nível de acesso (token → usuário ativo → papel). */
export type MiddlewaresAcesso = {
  /** Só token válido (rotas que tratam o usuário por conta própria). */
  autenticado: RequestHandler[];
  leitura: RequestHandler[];
  escrita: RequestHandler[];
  admin: RequestHandler[];
};

export function criarMiddlewaresAcesso(usuarioGateway: UsuarioGateway): MiddlewaresAcesso {
  const exigirUsuarioAtivo = criarExigirUsuarioAtivo(usuarioGateway);
  return {
    autenticado: [autenticarJwt],
    leitura: [autenticarJwt, exigirUsuarioAtivo],
    escrita: [autenticarJwt, exigirUsuarioAtivo, autorizarEscrita],
    admin: [autenticarJwt, exigirUsuarioAtivo, autorizarAdmin],
  };
}
