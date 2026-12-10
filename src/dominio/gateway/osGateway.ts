import type { ContadorOs } from "../entidade/contadorOs";

export type IncrementarContadorOsInput = {
  dataKey: string;
  dataOs: string;
  empresa: string;
  relatorioId: string;
  seqInicial?: number;
};

export interface OsGateway {
  incrementarContador(input: IncrementarContadorOsInput): Promise<ContadorOs>;
  /** Maior sequência já usada em números de OS da empresa no dia (DDMMYY). */
  maiorSequencia(empresa: string, dataOs: string): Promise<number>;
}
