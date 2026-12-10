import type { UsuarioGateway } from "../../dominio/gateway/usuarioGateway";
import { tokenHash } from "../../helpers/token";
import type { CasoDeUso } from "../casoDeUso";

export type EncerrarSessaoInputDto = { refreshToken?: string };

/** Logout idempotente: sem token válido apenas não faz nada. */
export class EncerrarSessao implements CasoDeUso<EncerrarSessaoInputDto, void> {
  private constructor(private readonly usuarioGateway: UsuarioGateway) {}

  public static criar(usuarioGateway: UsuarioGateway) {
    return new EncerrarSessao(usuarioGateway);
  }

  public async executar({ refreshToken }: EncerrarSessaoInputDto): Promise<void> {
    if (!refreshToken) return;
    await this.usuarioGateway.limparRefreshPorHash(tokenHash(refreshToken));
  }
}
