import type { Empresa } from "../../../dominio/entidade/empresa";
import type { EmpresaGateway } from "../../../dominio/gateway/empresaGateway";
import { BaseDynamoRepositorio } from "./baseDynamoRepositorio";

export class EmpresaDynamoRepositorio extends BaseDynamoRepositorio implements EmpresaGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new EmpresaDynamoRepositorio();
  }

  public listar() {
    return this.listarDocs<Empresa>("empresa");
  }

  public buscarPorId(id: string) {
    return this.buscarDoc<Empresa>("empresa", id);
  }

  public async existePorNome(nome: string) {
    const empresas = await this.listar();
    return empresas.some((empresa) => empresa.nome === nome);
  }

  public salvar(empresa: Empresa) {
    return this.salvarDoc("empresa", empresa);
  }
}
