import { v4 as uuid } from "uuid";
import type { EmpresaPublica } from "../../dominio/entidade/empresa";
import type { EmpresaGateway } from "../../dominio/gateway/empresaGateway";
import { empresaPublica, normalizarEmpresa, type DadosEmpresa } from "../../dominio/regras/empresa";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export type EmpresaOutputDto = { empresa: EmpresaPublica };

export class CadastrarEmpresa implements CasoDeUso<DadosEmpresa, EmpresaOutputDto> {
  private constructor(private readonly empresaGateway: EmpresaGateway) {}

  public static criar(empresaGateway: EmpresaGateway) {
    return new CadastrarEmpresa(empresaGateway);
  }

  public async executar(dados: DadosEmpresa): Promise<EmpresaOutputDto> {
    if (await this.empresaGateway.existePorNome(dados.nome.trim())) {
      throw ErroPersonalizado.criar({ mensagem: "Empresa já cadastrada.", status: StatusErro.erroConflito });
    }
    const empresa = await this.empresaGateway.salvar(normalizarEmpresa(dados, uuid()));
    return { empresa: empresaPublica(empresa) };
  }
}
