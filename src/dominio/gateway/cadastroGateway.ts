import type { CadastroGlobal } from "../entidade/cadastroGlobal";
import type { ItemCadastro, TipoItemCadastro } from "../entidade/itemCadastro";

export interface CadastroGateway {
  buscarCadastroGlobal(): Promise<CadastroGlobal | null>;
  salvarCadastroGlobal(cadastro: CadastroGlobal): Promise<CadastroGlobal>;
  listarItens(tipo: TipoItemCadastro): Promise<ItemCadastro[]>;
  /** Mantém ativos exatamente os nomes informados (inativa os demais) e devolve os ativos ordenados. */
  sincronizarItensPorNome(tipo: TipoItemCadastro, nomes: string[]): Promise<ItemCadastro[]>;
}
