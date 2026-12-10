import { CADASTRO_GLOBAL_ID, type CadastroGlobal } from "../../../dominio/entidade/cadastroGlobal";
import type { ItemCadastro, TipoItemCadastro } from "../../../dominio/entidade/itemCadastro";
import type { CadastroGateway } from "../../../dominio/gateway/cadastroGateway";
import { agoraIso, BaseDynamoRepositorio } from "./baseDynamoRepositorio";

function idAleatorio() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class CadastroDynamoRepositorio extends BaseDynamoRepositorio implements CadastroGateway {
  private constructor() {
    super();
  }

  public static criar() {
    return new CadastroDynamoRepositorio();
  }

  public buscarCadastroGlobal() {
    return this.buscarDoc<CadastroGlobal>("cadastro_global", CADASTRO_GLOBAL_ID);
  }

  public salvarCadastroGlobal(cadastro: CadastroGlobal) {
    return this.salvarDoc("cadastro_global", cadastro);
  }

  public listarItens(tipo: TipoItemCadastro) {
    return this.listarDocs<ItemCadastro>(tipo);
  }

  public async sincronizarItensPorNome(tipo: TipoItemCadastro, nomes: string[]) {
    const atuais = await this.listarItens(tipo);
    const porNome = new Map(atuais.map((item) => [item.nome, item]));
    const agora = agoraIso();
    const ativos: ItemCadastro[] = [];

    for (const item of atuais) {
      if (!nomes.includes(item.nome) && item.ativo !== false) {
        await this.salvarDoc(tipo, { ...item, ativo: false, updatedAt: agora });
      }
    }

    for (const nome of nomes) {
      const existente = porNome.get(nome);
      const salvo = await this.salvarDoc<ItemCadastro>(tipo, {
        id: existente?.id || idAleatorio(),
        nome,
        ativo: true,
        createdAt: existente?.createdAt || agora,
      });
      ativos.push(salvo);
    }

    return ativos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }
}
