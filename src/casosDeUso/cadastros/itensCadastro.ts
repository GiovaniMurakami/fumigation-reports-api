import type { ItemCadastro, TipoItemCadastro } from "../../dominio/entidade/itemCadastro";
import type { CadastroGateway } from "../../dominio/gateway/cadastroGateway";
import { limparLista } from "../../helpers/texto";

export type ItemCadastroPublico = Pick<ItemCadastro, "id" | "nome" | "ativo" | "createdAt" | "updatedAt">;

export type ItensCadastroOutputDto = { itens: ItemCadastroPublico[] };

export function itemCadastroPublico(item: ItemCadastro): ItemCadastroPublico {
  const { id, nome, ativo, createdAt, updatedAt } = item;
  return { id, nome, ativo, createdAt, updatedAt };
}

/** Ativos (ativo ausente conta como ativo) em ordem alfabética. */
export async function listarItensAtivos(gateway: CadastroGateway, tipo: TipoItemCadastro): Promise<ItensCadastroOutputDto> {
  const itens = (await gateway.listarItens(tipo))
    .filter((item) => item.ativo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return { itens: itens.map(itemCadastroPublico) };
}

export async function sincronizarItens(gateway: CadastroGateway, tipo: TipoItemCadastro, nomes: string[]): Promise<ItensCadastroOutputDto> {
  const itens = await gateway.sincronizarItensPorNome(tipo, limparLista(nomes));
  return { itens: itens.map(itemCadastroPublico) };
}
