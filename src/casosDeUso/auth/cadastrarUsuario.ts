import bcrypt from "bcryptjs";
import { v4 as uuid } from "uuid";
import type { UsuarioPublico } from "../../dominio/entidade/usuario";
import type { LimiteTentativasGateway } from "../../dominio/gateway/limiteTentativasGateway";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import { erroMuitasTentativas, LIMITES, registrarTentativa } from "../../dominio/regras/limiteTentativas";
import type { CasoDeUso } from "../casoDeUso";

export const CUSTO_BCRYPT = 12;

export const MENSAGEM_CADASTRO_RECEBIDO = "Cadastro recebido. Aguarde um admin validar seu acesso.";

export type CadastrarUsuarioInputDto = {
  nome: string;
  email: string;
  senha: string;
  ip: string;
};

export type CadastrarUsuarioOutputDto = UsuarioPublico & { mensagem: string };

/**
 * O primeiro usuário vira admin ativo; os demais aguardam validação como leitor.
 * E-mail já cadastrado recebe a mesma resposta de sucesso (sem gravar nada) para não revelar contas.
 */
export class CadastrarUsuario implements CasoDeUso<CadastrarUsuarioInputDto, CadastrarUsuarioOutputDto> {
  private constructor(
    private readonly usuarioGateway: UsuarioGateway,
    private readonly limiteTentativas: LimiteTentativasGateway,
  ) {}

  public static criar(usuarioGateway: UsuarioGateway, limiteTentativas: LimiteTentativasGateway) {
    return new CadastrarUsuario(usuarioGateway, limiteTentativas);
  }

  public async executar(input: CadastrarUsuarioInputDto): Promise<CadastrarUsuarioOutputDto> {
    if (await registrarTentativa(this.limiteTentativas, LIMITES.cadastroIp, input.ip)) {
      throw erroMuitasTentativas();
    }

    const email = input.email.toLowerCase();
    const senhaHash = await bcrypt.hash(input.senha, CUSTO_BCRYPT);
    const novo = {
      id: uuid(),
      nome: input.nome,
      email,
      senhaHash,
      empresa: "",
      empresas: [],
      tiposControle: [],
      role: "leitor",
      status: "pendente",
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
    };

    if (await this.usuarioGateway.buscarPorEmail(email)) {
      return { ...usuarioPublico(novo), mensagem: MENSAGEM_CADASTRO_RECEBIDO };
    }

    const primeiroUsuario = (await this.usuarioGateway.contar()) === 0;
    const usuario = await this.usuarioGateway.salvar({
      ...novo,
      role: primeiroUsuario ? "admin" : "leitor",
      status: primeiroUsuario ? "ativo" : "pendente",
    });

    return {
      ...usuarioPublico(usuario),
      mensagem: primeiroUsuario ? "Primeiro usuário criado como admin." : MENSAGEM_CADASTRO_RECEBIDO,
    };
  }
}
