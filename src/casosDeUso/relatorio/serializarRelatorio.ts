import type { Relatorio } from "../../dominio/entidade/relatorio";
import type { ArmazenamentoGateway } from "../../dominio/gateway/armazenamentoGateway";
import { tokenAtual } from "../../dominio/regras/compartilhamento";
import { urlPublicaCompartilhamento } from "../../helpers/urlsPublicas";

export type OpcoesSerializacao = { incluirLinkCompartilhamento?: boolean };

export type RelatorioSerializado = Omit<Relatorio, "usuarioId" | "compartilhamento"> & {
  compartilhamentoAtivo?: boolean;
  linkCompartilhamento?: string;
};

/** Remove campos internos (dono, token de compartilhamento e _id legado do Mongo). */
export function semInternos(relatorio: Relatorio, opcoes: OpcoesSerializacao = {}): RelatorioSerializado {
  const { _id: _legado, usuarioId: _usuarioId, compartilhamento, ...publico } = relatorio as Relatorio & { _id?: unknown };
  const saida: RelatorioSerializado = publico;
  if (opcoes.incluirLinkCompartilhamento) {
    const token = tokenAtual("relatorio", relatorio.id, compartilhamento);
    saida.compartilhamentoAtivo = Boolean(token);
    saida.linkCompartilhamento = token ? urlPublicaCompartilhamento(token) : "";
  }
  return saida;
}

export class SerializadorRelatorio {
  private constructor(private readonly armazenamento: ArmazenamentoGateway) {}

  public static criar(armazenamento: ArmazenamentoGateway) {
    return new SerializadorRelatorio(armazenamento);
  }

  /** Versão pública com URLs de fotos/assinaturas pré-assinadas (quando há bucket). */
  public async comFotosAssinadas(relatorio: Relatorio, opcoes: OpcoesSerializacao = {}): Promise<RelatorioSerializado> {
    const publico = semInternos(relatorio, opcoes);
    if (!this.armazenamento.configurado()) return publico;

    publico.fotos = await Promise.all((publico.fotos || []).map(async (foto) => ({
      ...foto,
      url: await this.armazenamento.assinarUrl(foto.chave) || foto.url,
    })));
    publico.assinaturas = await Promise.all((publico.assinaturas || []).map(async (assinatura) => ({
      ...assinatura,
      url: await this.armazenamento.assinarUrl(String(assinatura.chave)) || assinatura.url,
    })));
    return publico;
  }
}
