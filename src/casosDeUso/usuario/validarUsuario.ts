import type { UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { normalizarTiposControle, usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { limparLista } from "../../helpers/texto";
import type { DadosValidacaoUsuario } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export type ValidarUsuarioInputDto = {
  id: string;
  adminId: string;
  dados: DadosValidacaoUsuario;
};

export type ValidarUsuarioOutputDto = { usuario: UsuarioPublico };

/** `empresas` tem prioridade; `empresa` (string única) é aceito por compatibilidade. */
function empresasDaValidacao(dados: DadosValidacaoUsuario) {
  const empresas = Array.isArray(dados.empresas) ? dados.empresas : dados.empresa ? [dados.empresa] : [];
  return limparLista(empresas);
}

export class ValidarUsuario implements CasoDeUso<ValidarUsuarioInputDto, ValidarUsuarioOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ValidarUsuario(usuarioGateway);
  }

  public async executar({ id, adminId, dados }: ValidarUsuarioInputDto): Promise<ValidarUsuarioOutputDto> {
    const empresas = empresasDaValidacao(dados);
    const tiposControle = normalizarTiposControle({ tiposControle: dados.tiposControle });
    if (dados.role === "leitor" && !empresas.length) {
      throw ErroPersonalizado.criar({
        mensagem: "Usuários com permissão de leitura devem estar vinculados a pelo menos uma empresa.",
        status: StatusErro.erroParametro,
      });
    }

    const atual = await this.usuarioGateway.buscarPorId(id);
    if (!atual) throw ErroPersonalizado.criar({ mensagem: "Usuário não encontrado.", status: StatusErro.erroNaoEncontrado });

    const usuario = await this.usuarioGateway.salvar({
      ...atual,
      empresa: empresas[0] || "",
      empresas,
      tiposControle,
      role: dados.role,
      status: "ativo",
      validadoPor: adminId,
      validadoEm: new Date().toISOString(),
    });

    return { usuario: usuarioPublico(usuario) };
  }
}
