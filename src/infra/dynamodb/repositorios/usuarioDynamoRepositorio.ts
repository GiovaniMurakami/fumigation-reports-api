import type { Usuario } from "../../../dominio/entidade/usuario";
import type { UsuarioGateway } from "../../../dominio/gateway/usuarioGateway";
import { BaseDynamoRepositorio } from "./baseDynamoRepositorio";

const tokenValido = (hashSalvo: string | undefined, expiraEm: string | Date | null | undefined, hash: string, agora: number) =>
  hashSalvo === hash && Boolean(expiraEm) && new Date(expiraEm as string).getTime() > agora;

export class UsuarioDynamoRepositorio extends BaseDynamoRepositorio implements UsuarioGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new UsuarioDynamoRepositorio();
  }

  public buscarPorId(id: string) {
    return this.buscarDoc<Usuario>("usuario", id);
  }

  public async buscarPorEmail(email: string) {
    const itens = await this.consultarTodos({
      IndexName: "GSI2",
      KeyConditionExpression: "gsi2pk = :pk",
      ExpressionAttributeValues: { ":pk": `EMAIL#${email.toLowerCase()}` },
    });
    return this.doItem<Usuario>(itens[0]);
  }

  public async buscarPorRefreshHash(hash: string) {
    const agora = Date.now();
    const usuarios = await this.buscarDocsPorToken<Usuario>("usuario", `REFRESH#${hash}`);
    return usuarios.find((usuario) => tokenValido(usuario.refreshTokenHash, usuario.refreshTokenExpiraEm, hash, agora)) || null;
  }

  public async buscarPorResetHash(hash: string) {
    const agora = Date.now();
    const usuarios = await this.buscarDocsPorToken<Usuario>("usuario", `RESET#${hash}`);
    return usuarios.find((usuario) => tokenValido(usuario.resetSenhaHash, usuario.resetSenhaExpiraEm, hash, agora)) || null;
  }

  public listar() {
    return this.listarDocs<Usuario>("usuario");
  }

  public async contar() {
    return (await this.listar()).length;
  }

  public salvar(usuario: Usuario) {
    return this.salvarDoc("usuario", usuario);
  }

  public excluir(id: string) {
    return this.excluirDoc("usuario", id);
  }

  public async limparRefreshPorHash(hash: string) {
    const usuarios = await this.buscarDocsPorToken<Usuario>("usuario", `REFRESH#${hash}`);
    const alvo = usuarios.find((usuario) => usuario.refreshTokenHash === hash);
    if (!alvo) return;
    await this.salvar({ ...alvo, refreshTokenHash: "", refreshTokenExpiraEm: null });
  }
}
