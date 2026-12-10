import type { EmpresaPublica } from "../../dominio/entidade/empresa";
import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { EmpresaGateway } from "../../dominio/gateway/empresaGateway";
import { empresaVisivelPara } from "../../dominio/regras/acessoRelatorios";
import { empresaPublica } from "../../dominio/regras/empresa";
import type { CasoDeUso } from "../casoDeUso";

export type ListarEmpresasInputDto = { perfil: PerfilUsuario };

export type ListarEmpresasOutputDto = { itens: EmpresaPublica[] };

export class ListarEmpresas implements CasoDeUso<ListarEmpresasInputDto, ListarEmpresasOutputDto> {
  private constructor(private readonly empresaGateway: EmpresaGateway) {}

  public static criar(empresaGateway: EmpresaGateway) {
    return new ListarEmpresas(empresaGateway);
  }

  public async executar({ perfil }: ListarEmpresasInputDto): Promise<ListarEmpresasOutputDto> {
    const empresas = (await this.empresaGateway.listar())
      .filter((empresa) => empresaVisivelPara(perfil, empresa.nome))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return { itens: empresas.map(empresaPublica) };
  }
}
