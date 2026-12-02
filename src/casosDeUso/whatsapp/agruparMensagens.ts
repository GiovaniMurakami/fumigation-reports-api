import { INTERVALO_PACOTE_SEGUNDOS } from "./configuracao";

export function agruparMensagens<T extends { grupoId: string; de: string; timestamp: number }>(mensagens: T[]) {
  const ordenadas = [...mensagens].sort((a, b) => a.timestamp - b.timestamp || a.grupoId.localeCompare(b.grupoId));
  const pacotes: T[][] = [];

  for (const mensagem of ordenadas) {
    const atual = pacotes[pacotes.length - 1];
    const ultima = atual?.[atual.length - 1];
    const mesmoPacote = Boolean(
      ultima
      && ultima.grupoId === mensagem.grupoId
      && ultima.de === mensagem.de
      && mensagem.timestamp - ultima.timestamp <= INTERVALO_PACOTE_SEGUNDOS,
    );
    if (mesmoPacote && atual) atual.push(mensagem);
    else pacotes.push([mensagem]);
  }

  return pacotes;
}
