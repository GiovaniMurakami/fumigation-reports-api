import type { Empresa } from "../entidade/empresa";

export interface EmpresaGateway {
  listar(): Promise<Empresa[]>;
  buscarPorId(id: string): Promise<Empresa | null>;
  existePorNome(nome: string): Promise<boolean>;
  salvar(empresa: Empresa): Promise<Empresa>;
}
