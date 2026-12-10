import bcrypt from "bcryptjs";
import { v4 as uuid } from "uuid";
import type { UsuarioPublico } from "../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { usuarioPublico } from "../../dominio/regras/acessoRelatorios";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { CasoDeUso } from "../casoDeUso";

export const CUSTO_BCRYPT = 12;

export type CadastrarUsuarioInputDto = {
  nome: string;
  email: string;
  senha: string;
};

export type CadastrarUsuarioOutputDto = UsuarioPublico & { mensagem: string };

/** O primeiro usuário vira admin ativo; os demais aguardam validação como leitor. */
export class CadastrarUsuario implements CasoDeUso<CadastrarUsuarioInputDto, CadastrarUsuarioOutputDto> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new CadastrarUsuario(usuarioGateway);
  }

  public async executar(input: CadastrarUsuarioInputDto): Promise<CadastrarUsuarioOutputDto> {
    const email = input.email.toLowerCase();
    if (await this.usuarioGateway.buscarPorEmail(email)) {
      throw ErroPersonalizado.criar({ mensagem: "E-mail já cadastrado.", status: StatusErro.erroConflito });
    }
    const primeiroUsuario = (await this.usuarioGateway.contar()) === 0;

    const usuario = await this.usuarioGateway.salvar({
      id: uuid(),
      nome: input.nome,
      email,
      senhaHash: await bcrypt.hash(input.senha, CUSTO_BCRYPT),
      empresa: "",
      empresas: [],
      tiposControle: [],
      role: primeiroUsuario ? "admin" : "leitor",
      status: primeiroUsuario ? "ativo" : "pendente",
      refreshTokenHash: "",
      refreshTokenExpiraEm: null,
    });

    return {
      ...usuarioPublico(usuario),
      mensagem: primeiroUsuario
        ? "Primeiro usuário criado como admin."
        : "Cadastro recebido. Aguarde um admin validar seu acesso.",
    };
  }
}
