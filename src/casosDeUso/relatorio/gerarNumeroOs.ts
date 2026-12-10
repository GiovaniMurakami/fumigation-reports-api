import type { OsGateway } from "../../dominio/gateway/osGateway";
import { chaveDataOs } from "../../dominio/regras/datas";
import { chaveContadorOs, formatarNumeroOs } from "../../dominio/regras/numeroOs";
import type { CasoDeUso } from "../casoDeUso";

export type GerarNumeroOsInputDto = {
  dataTratamento: Date;
  empresa: string;
  relatorioId: string;
};

/**
 * OS-DDMMYY/NNN sequencial por empresa e dia (fuso SP). O contador atômico parte da maior
 * sequência já usada nos relatórios, para não colidir com números legados.
 */
export class GerarNumeroOs implements CasoDeUso<GerarNumeroOsInputDto, string> {
  private constructor(private readonly osGateway: OsGateway) {}

  public static criar(osGateway: OsGateway) {
    return new GerarNumeroOs(osGateway);
  }

  public async executar({ dataTratamento, empresa, relatorioId }: GerarNumeroOsInputDto): Promise<string> {
    const dataOs = chaveDataOs(dataTratamento);
    const seqInicial = await this.osGateway.maiorSequencia(empresa, dataOs);
    const contador = await this.osGateway.incrementarContador({
      dataKey: chaveContadorOs(empresa, dataOs),
      dataOs,
      empresa,
      relatorioId,
      seqInicial,
    });
    return formatarNumeroOs(dataOs, contador.seq);
  }
}
