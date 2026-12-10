import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { EmailGateway, ResultadoEnvioEmail } from "../../dominio/gateway/emailGateway";
import type { EmpresaGateway } from "../../dominio/gateway/empresaGateway";
import type { RelatorioGateway } from "../../dominio/gateway/relatorioGateway";
import { obterOuCriarCompartilhamento } from "../../dominio/regras/compartilhamento";
import { destinatariosPorTipo, empresaPorNome } from "../../dominio/regras/notificacao";
import { montarConteudoEmailRelatorio } from "../../helpers/email/emailNovoRelatorio";
import { urlPublicaCompartilhamento } from "../../helpers/urlsPublicas";
import type { CasoDeUso } from "../casoDeUso";

/** E-mail aos destinatários configurados na empresa para o tipo do relatório, com link público. */
export class NotificarCriacaoRelatorio implements CasoDeUso<Relatorio, ResultadoEnvioEmail> {
  private constructor(
    private readonly empresaGateway: EmpresaGateway,
    private readonly relatorioGateway: RelatorioGateway,
    private readonly emailGateway: EmailGateway,
  ) {}

  public static criar(empresaGateway: EmpresaGateway, relatorioGateway: RelatorioGateway, emailGateway: EmailGateway) {
    return new NotificarCriacaoRelatorio(empresaGateway, relatorioGateway, emailGateway);
  }

  public async executar(relatorio: Relatorio): Promise<ResultadoEnvioEmail> {
    const empresa = empresaPorNome(await this.empresaGateway.listar(), relatorio.empresa || "");
    const para = destinatariosPorTipo(empresa?.notificacoesEmail, relatorio.tipoControle);
    if (!para.length) return { enviado: false, motivo: "sem destinatários" };

    const { token, compartilhamento, criado } = obterOuCriarCompartilhamento(relatorio);
    if (criado) await this.relatorioGateway.salvar({ ...relatorio, compartilhamento });
    const conteudo = montarConteudoEmailRelatorio(relatorio, urlPublicaCompartilhamento(token));
    return this.emailGateway.enviar({ para, ...conteudo });
  }
}
