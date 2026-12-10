import type { ArmazenamentoGateway } from "../dominio/gateway/armazenamentoGateway";
import type { EmailGateway } from "../dominio/gateway/emailGateway";
import type { EstoqueGateway } from "../dominio/gateway/estoqueGateway";
import { EstoqueServico } from "../infra/services/estoqueServico";
import { S3Servico } from "../infra/services/s3Servico";
import { SesServico } from "../infra/services/sesServico";

export type Servicos = {
  armazenamento: ArmazenamentoGateway;
  email: EmailGateway;
  estoque: EstoqueGateway;
};

export function criarServicos(): Servicos {
  return {
    armazenamento: S3Servico.criar(),
    email: SesServico.criar(),
    estoque: EstoqueServico.criar(),
  };
}
