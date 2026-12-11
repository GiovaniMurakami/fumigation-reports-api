import type { PerfilUsuario, UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import {
  adminRestrito,
  contidoEm,
  normalizarTiposControle,
  perfilUsuario,
  usuarioAdministravelPor,
  usuarioPublico,
} from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { limparLista } from "../../helpers/texto";
import type { DadosValidacaoUsuario } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export type ValidarUsuarioInputDto = {
  id: string;
  admin: PerfilUsuario;
  dados: DadosValidacaoUsuario;
};

export type ValidarUsuarioOutputDto = { usuario: UsuarioPublico };

const proibido = (mensagem: string) => ErroPersonalizado.criar({ mensagem, status: StatusErro.erroProibido });

export const usuarioNaoEncontrado = () =>
  ErroPersonalizado.criar({ mensagem: "Usuário não encontrado.", status: StatusErro.erroNaoEncontrado });

/** `empresas` tem prioridade; `empresa` (string única) é aceito por compatibilidade. */
function empresasDaValidacao(dados: DadosValidacaoUsuario) {
  const empresas = Array.isArray(dados.empresas) ? dados.empresas : dados.empresa ? [dados.empresa] : [];
  return limparLista(empresas);
}

/** Admin restrito não concede acesso além do seu: nada de admin, empresas vazias (global) ou fora das suas. */
function validarConcessao(admin: PerfilUsuario, empresas: string[], tiposControle: string[], role: string) {
  if (!adminRestrito(admin)) return;
  if (role === "admin") throw proibido("Apenas administradores sem restrição de empresa podem conceder o perfil admin.");
  if (!empresas.length || !contidoEm(empresas, admin.empresas)) {
    throw proibido("Você só pode vincular o usuário às suas empresas.");
  }
  if (admin.tiposControle.length && (!tiposControle.length || !contidoEm(tiposControle, admin.tiposControle))) {
    throw proibido("Você só pode liberar os tipos de controle do seu perfil.");
  }
}

export class ValidarUsuario implements CasoDeUso<ValidarUsuarioInputDto, ValidarUsuarioOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new ValidarUsuario(usuarioGateway);
  }

  public async executar({ id, admin, dados }: ValidarUsuarioInputDto): Promise<ValidarUsuarioOutputDto> {
    if (admin.id === id) throw proibido("Você não pode alterar o próprio usuário.");

    const empresas = empresasDaValidacao(dados);
    const tiposControle = normalizarTiposControle({ tiposControle: dados.tiposControle });
    if (dados.role === "leitor" && !empresas.length) {
      throw ErroPersonalizado.criar({
        mensagem: "Usuários com permissão de leitura devem estar vinculados a pelo menos uma empresa.",
        status: StatusErro.erroParametro,
      });
    }

    const atual = await this.usuarioGateway.buscarPorId(id);
    if (!atual || !usuarioAdministravelPor(admin, atual)) throw usuarioNaoEncontrado();
    if (adminRestrito(admin) && perfilUsuario(atual).role === "admin") {
      throw proibido("Apenas administradores sem restrição de empresa podem alterar outros administradores.");
    }
    validarConcessao(admin, empresas, tiposControle, dados.role);

    const usuario = await this.usuarioGateway.salvar({
      ...atual,
      empresa: empresas[0] || "",
      empresas,
      tiposControle,
      role: dados.role,
      status: "ativo",
      validadoPor: admin.id,
      validadoEm: new Date().toISOString(),
    });

    return { usuario: usuarioPublico(usuario) };
  }
}
