import type { PerfilUsuario } from "../../dominio/entidade/usuario";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { obterOuCriarCompartilhamento } from "../../dominio/regras/compartilhamento";
import { urlCompartilhamentoOuLocal } from "../../helpers/urlsPublicas";
import type { CasoDeUso } from "../casoDeUso";
import { buscarRelatorioVisivel } from "./relatorioVisivel";

export type CompartilharRelatorioInputDto = { perfil: PerfilUsuario; id: string };

export type CompartilharRelatorioOutputDto = { url: string; reutilizado: boolean };

/** Link público estável: o token é derivado do id + versão e reutilizado enquanto ativo. */
export class CompartilharRelatorio implements CasoDeUso<CompartilharRelatorioInputDto, CompartilharRelatorioOutputDto> {
  private constructor(private readonly relatorioGateway: RelatorioGateway) {}

  public static criar(relatorioGateway: RelatorioGateway) {
    return new CompartilharRelatorio(relatorioGateway);
  }

  public async executar({ perfil, id }: CompartilharRelatorioInputDto): Promise<CompartilharRelatorioOutputDto> {
    const item = await buscarRelatorioVisivel(this.relatorioGateway, perfil, id);
    const { token, compartilhamento, criado, salvar } = obterOuCriarCompartilhamento(item);
    if (salvar) {
      await this.relatorioGateway.salvar({ ...item, compartilhamento });
    }
    return { url: urlCompartilhamentoOuLocal(token), reutilizado: !criado };
  }
}
