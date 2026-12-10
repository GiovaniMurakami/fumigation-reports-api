import type { PacoteGateway } from "../../dominio/gateway/pacoteGateway";
import { idPacoteCompartilhamento, idPacoteSemanal } from "../../dominio/regras/compartilhamento";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import type { DadosRevogarPacote } from "../../helpers/validacao/schemas";
import type { CasoDeUso } from "../casoDeUso";

export class RevogarPacote implements CasoDeUso<DadosRevogarPacote, void> {
  private constructor(private readonly pacoteGateway: PacoteGateway) {}

  public static criar(pacoteGateway: PacoteGateway) {
    return new RevogarPacote(pacoteGateway);
  }

  public async executar({ weekKey, tipoControle, cliente }: DadosRevogarPacote): Promise<void> {
    const pacoteId = idPacoteCompartilhamento(weekKey, { tipoControle, cliente });
    // Pacotes antigos (só por tipo) usavam o id semanal.
    const existente = await this.pacoteGateway.buscarPorId(pacoteId)
      || (tipoControle && !cliente
        ? await this.pacoteGateway.buscarPorId(idPacoteSemanal(weekKey, tipoControle))
        : null);
    if (!existente) {
      throw ErroPersonalizado.criar({ mensagem: "Pacote não encontrado.", status: StatusErro.erroNaoEncontrado });
    }

    await this.pacoteGateway.salvar({ ...existente, ativo: false });
  }
}
