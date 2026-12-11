/** Contadores por janela fixa (ex.: falhas de login por IP/e-mail). */
export interface LimiteTentativasGateway {
  /** Tentativas já registradas na janela atual da chave. */
  contar(chave: string, janelaSegundos: number): Promise<number>;
  /** Soma uma tentativa na janela atual e devolve o total. */
  registrar(chave: string, janelaSegundos: number): Promise<number>;
  limpar(chave: string, janelaSegundos: number): Promise<void>;
}
