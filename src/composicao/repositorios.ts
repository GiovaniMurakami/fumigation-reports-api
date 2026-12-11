import type { CadastroGateway } from "../dominio/gateway/cadastroGateway";
import type { EmpresaGateway } from "../dominio/gateway/empresaGateway";
import type { LimiteTentativasGateway } from "../dominio/gateway/limiteTentativasGateway";
import type { OsGateway } from "../dominio/gateway/osGateway";
import type { PacoteGateway } from "../dominio/gateway/pacoteGateway";
import type { RelatorioGateway } from "../dominio/gateway/relatorioGateway";
import type { UsuarioGateway } from "../dominio/gateway/usuarioGateway";
import { CadastroDynamoRepositorio } from "../infra/dynamodb/repositorios/cadastroDynamoRepositorio";
import { EmpresaDynamoRepositorio } from "../infra/dynamodb/repositorios/empresaDynamoRepositorio";
import { LimiteTentativasDynamoRepositorio } from "../infra/dynamodb/repositorios/limiteTentativasDynamoRepositorio";
import { OsDynamoRepositorio } from "../infra/dynamodb/repositorios/osDynamoRepositorio";
import { PacoteDynamoRepositorio } from "../infra/dynamodb/repositorios/pacoteDynamoRepositorio";
import { RelatorioDynamoRepositorio } from "../infra/dynamodb/repositorios/relatorioDynamoRepositorio";
import { UsuarioDynamoRepositorio } from "../infra/dynamodb/repositorios/usuarioDynamoRepositorio";

export type Repositorios = {
  usuario: UsuarioGateway;
  empresa: EmpresaGateway;
  cadastro: CadastroGateway;
  relatorio: RelatorioGateway;
  pacote: PacoteGateway;
  os: OsGateway;
  limiteTentativas: LimiteTentativasGateway;
};

export function criarRepositorios(): Repositorios {
  return {
    usuario: UsuarioDynamoRepositorio.criar(),
    empresa: EmpresaDynamoRepositorio.criar(),
    cadastro: CadastroDynamoRepositorio.criar(),
    relatorio: RelatorioDynamoRepositorio.criar(),
    pacote: PacoteDynamoRepositorio.criar(),
    os: OsDynamoRepositorio.criar(),
    limiteTentativas: LimiteTentativasDynamoRepositorio.criar(),
  };
}
