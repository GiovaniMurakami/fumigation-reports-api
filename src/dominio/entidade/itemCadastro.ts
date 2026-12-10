/** Item das listas simples de cadastro (clientes e funcionários). */
export type ItemCadastro = {
  id: string;
  nome: string;
  ativo?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type TipoItemCadastro = "cliente" | "funcionario";
