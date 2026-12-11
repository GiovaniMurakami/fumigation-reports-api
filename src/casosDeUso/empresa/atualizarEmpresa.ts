import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { EmpresaGateway } from "../../dominio/gateway/empresaGateway";
import { adminRestrito, empresaVisivelPara } from "../../dominio/regras/acessoRelatorios";
import { empresaPublica, normalizarEmpresa, type DadosEmpresa } from "../../dominio/regras/empresa";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";
import type { EmpresaOutputDto } from "./cadastrarEmpresa";

export type AtualizarEmpresaInputDto = { id: string; dados: DadosEmpresa; admin: PerfilUsuario };

/** Admin restrito só altera as próprias empresas e não as renomeia (usuários e relatórios referenciam o nome). */
export class AtualizarEmpresa implements CasoDeUso<AtualizarEmpresaInputDto, EmpresaOutputDto> {
  private constructor(private readonly empresaGateway: EmpresaGateway) {}

  public static criar(empresaGateway: EmpresaGateway) {
    return new AtualizarEmpresa(empresaGateway);
  }

  public async executar({ id, dados, admin }: AtualizarEmpresaInputDto): Promise<EmpresaOutputDto> {
    const atual = await this.empresaGateway.buscarPorId(id);
    if (!atual || !empresaVisivelPara(admin, atual.nome)) {
      throw ErroPersonalizado.criar({ mensagem: "Empresa não encontrada.", status: StatusErro.erroNaoEncontrado });
    }
    const normalizada = normalizarEmpresa(dados, id);
    if (adminRestrito(admin) && normalizada.nome !== atual.nome) {
      throw ErroPersonalizado.criar({
        mensagem: "Apenas administradores sem restrição de empresa podem renomear empresas.",
        status: StatusErro.erroProibido,
      });
    }

    const empresa = await this.empresaGateway.salvar({ ...atual, ...normalizada });
    return { empresa: empresaPublica(empresa) };
  }
}
