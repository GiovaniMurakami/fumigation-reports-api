import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { ContadorOs } from "../../../dominio/entidade/contadorOs";
import type { Relatorio } from "../../../dominio/entidade/relatorio";
import type { IncrementarContadorOsInput, OsGateway } from "../../../dominio/gateway/osGateway";
import { sequenciaNumeroOs } from "../../../dominio/regras/numeroOs";
import { agoraIso, BaseDynamoRepositorio } from "./baseDynamoRepositorio";

export class OsDynamoRepositorio extends BaseDynamoRepositorio implements OsGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new OsDynamoRepositorio();
  }

  public async incrementarContador(input: IncrementarContadorOsInput): Promise<ContadorOs> {
    const id = input.dataKey;
    const agora = agoraIso();
    const key = this.chave("os_counter", id);
    const zero = input.seqInicial && input.seqInicial > 0 ? input.seqInicial : 0;

    // Só atributos top-level no incremento atômico: paths aninhados em `payload.*`
    // quebram quando o item ainda não existe (payload não é um Map).
    const resultado = await this.db.send(new UpdateCommand({
      TableName: this.tabela,
      Key: key,
      UpdateExpression: `
        SET #seq = if_not_exists(#seq, :zero) + :one,
            dataKey = if_not_exists(dataKey, :dk),
            dataOs = :dos,
            empresa = :emp,
            ultimoRelatorioId = :rid,
            updatedAt = :now,
            createdAt = if_not_exists(createdAt, :now),
            entityType = :et,
            #collection = :col,
            id = :id,
            gsi1pk = :g1pk,
            gsi1sk = :g1sk,
            #source = :src,
            mongoId = if_not_exists(mongoId, :id)
      `.replace(/\s+/g, " ").trim(),
      ExpressionAttributeNames: {
        "#seq": "seq",
        "#collection": "collection",
        "#source": "source",
      },
      ExpressionAttributeValues: {
        ":zero": zero,
        ":one": 1,
        ":dk": id,
        ":dos": input.dataOs,
        ":emp": input.empresa,
        ":rid": input.relatorioId,
        ":now": agora,
        ":et": "os_counter",
        ":col": "fumigacao_os_counters",
        ":id": id,
        ":g1pk": "TYPE#os_counter",
        ":g1sk": `TS#${agora}#ID#${id}`,
        ":src": "api",
      },
      ReturnValues: "ALL_NEW",
    }));

    const contador: ContadorOs = {
      id,
      dataKey: id,
      dataOs: input.dataOs,
      empresa: input.empresa,
      seq: Number(resultado.Attributes?.seq) || zero + 1,
      ultimoRelatorioId: input.relatorioId,
      createdAt: String(resultado.Attributes?.createdAt || agora),
      updatedAt: agora,
    };

    await this.db.send(new UpdateCommand({
      TableName: this.tabela,
      Key: key,
      UpdateExpression: "SET payload = :payload",
      ExpressionAttributeValues: { ":payload": contador },
    }));

    return contador;
  }

  public async maiorSequencia(empresa: string, dataOs: string) {
    const relatorios = await this.listarDocs<Relatorio>("relatorio");
    return relatorios.reduce((maior, item) => {
      if (item.empresa !== empresa) return maior;
      const seq = sequenciaNumeroOs(item.numeroOs, dataOs);
      return seq === null ? maior : Math.max(maior, seq);
    }, 0);
  }
}
