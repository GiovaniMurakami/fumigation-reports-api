import { Request } from "express";

type RequestLambda = Request & { requestContext?: { http?: { sourceIp?: string }; identity?: { sourceIp?: string } } };

/** IP de origem visto pelo API Gateway (não forjável pelo cliente); localmente, o do socket. */
export function ipCliente(request: Request) {
  const contexto = (request as RequestLambda).requestContext;
  return contexto?.http?.sourceIp || contexto?.identity?.sourceIp || request.ip || request.socket?.remoteAddress || "desconhecido";
}
