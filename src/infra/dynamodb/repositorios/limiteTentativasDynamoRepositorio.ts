import { DeleteCommand, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { LimiteTentativasGateway } from "../../../dominio/gateway/limiteTentativasGateway";
import { BaseDynamoRepositorio } from "./baseDynamoRepositorio";

/** Atributo TTL da tabela (epoch em segundos). */
export const ATRIBUTO_TTL = "expiraEm";

const agoraSegundos = () => Math.floor(Date.now() / 1000);

/**
 * Janela fixa por item (pk LIMITE#chave, sk JANELA#inicio) com TTL. A remoção por TTL é tardia
 * (até ~48 h), por isso a expiração também é conferida na leitura.
 */
export class LimiteTentativasDynamoRepositorio extends BaseDynamoRepositorio implements LimiteTentativasGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new LimiteTentativasDynamoRepositorio();
  }

  private janela(chave: string, janelaSegundos: number) {
    const agora = agoraSegundos();
    const inicio = agora - (agora % janelaSegundos);
    return {
      key: { pk: `LIMITE#${chave}`, sk: `JANELA#${inicio}` },
      expiraEm: inicio + janelaSegundos,
      agora,
    };
  }

  public async contar(chave: string, janelaSegundos: number) {
    const { key, agora } = this.janela(chave, janelaSegundos);
    const resultado = await this.db.send(new GetCommand({ TableName: this.tabela, Key: key }));
    const item = resultado.Item as Record<string, unknown> | undefined;
    if (!item || Number(item[ATRIBUTO_TTL]) <= agora) return 0;
    return Number(item.tentativas) || 0;
  }

  public async registrar(chave: string, janelaSegundos: number) {
    const { key, expiraEm } = this.janela(chave, janelaSegundos);
    const resultado = await this.db.send(new UpdateCommand({
      TableName: this.tabela,
      Key: key,
      UpdateExpression: "ADD tentativas :um SET #ttl = :exp, entityType = :et",
      ExpressionAttributeNames: { "#ttl": ATRIBUTO_TTL },
      ExpressionAttributeValues: { ":um": 1, ":exp": expiraEm, ":et": "limite_tentativas" },
      ReturnValues: "ALL_NEW",
    }));
    return Number(resultado.Attributes?.tentativas) || 1;
  }

  public async limpar(chave: string, janelaSegundos: number) {
    const { key } = this.janela(chave, janelaSegundos);
    await this.db.send(new DeleteCommand({ TableName: this.tabela, Key: key }));
  }
}
