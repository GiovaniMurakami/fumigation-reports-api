import type { EmpresaGateway } from "../../dominio/gateway/empresaGateway";
import { empresaPublica, normalizarEmpresa, type DadosEmpresa } from "../../dominio/regras/empresa";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import type { EmpresaOutputDto } from "./cadastrarEmpresa";

export type AtualizarEmpresaInputDto = { id: string; dados: DadosEmpresa };

export class AtualizarEmpresa implements CasoDeUso<AtualizarEmpresaInputDto, EmpresaOutputDto> {
  private constructor(private readonly empresaGateway: EmpresaGateway) {}

  public static criar(empresaGateway: EmpresaGateway) {
    return new AtualizarEmpresa(empresaGateway);
  }

  public async executar({ id, dados }: AtualizarEmpresaInputDto): Promise<EmpresaOutputDto> {
    const atual = await this.empresaGateway.buscarPorId(id);
    if (!atual) throw ErroPersonalizado.criar({ mensagem: "Empresa não encontrada.", status: StatusErro.erroNaoEncontrado });

    const empresa = await this.empresaGateway.salvar({ ...atual, ...normalizarEmpresa(dados, id) });
    return { empresa: empresaPublica(empresa) };
  }
}
