export const CADASTRO_GLOBAL_ID = "global";

export type Assinatura = {
  id: string;
  nome: string;
  cargo?: string;
  url: string;
  chave: string;
  contentType: string;
};

export type CadastroGlobal = {
  id: string;
  assinaturas?: Assinatura[];
  createdAt?: string;
  updatedAt?: string;
};
