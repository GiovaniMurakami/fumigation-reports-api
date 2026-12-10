export const escaparRegex = (valor: string) => valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Remove espaços nas pontas, vazios e repetidos (mantém a ordem). */
export const limparLista = (itens: string[]) => [...new Set(itens.map((item) => item.trim()).filter(Boolean))];
