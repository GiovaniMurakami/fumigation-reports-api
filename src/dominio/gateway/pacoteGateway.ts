import type { PacoteCompartilhamento } from "../entidade/pacoteCompartilhamento";

export interface PacoteGateway {
  buscarPorId(id: string): Promise<PacoteCompartilhamento | null>;
  /** Pacote ativo para o hash do token público. */
  buscarPorTokenHash(hash: string): Promise<PacoteCompartilhamento | null>;
  salvar(pacote: PacoteCompartilhamento): Promise<PacoteCompartilhamento>;
}
