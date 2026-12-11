import type { LimiteTentativasGateway } from "../gateway/limiteTentativasGateway";
import { ErroPersonalizado } from "../../helpers/error/ErroPersonalizado";
import { StatusErro } from "../../helpers/error/statusErro";
import { tokenHash } from "../../helpers/token";

export type RegraLimite = { prefixo: string; maximo: number; janelaSegundos: number };

export const LIMITES = {
  loginIp: { prefixo: "login:ip", maximo: 10, janelaSegundos: 15 * 60 },
  loginEmail: { prefixo: "login:email", maximo: 10, janelaSegundos: 15 * 60 },
  cadastroIp: { prefixo: "cadastro:ip", maximo: 5, janelaSegundos: 60 * 60 },
  redefinicaoIp: { prefixo: "redefinicao:ip", maximo: 10, janelaSegundos: 60 * 60 },
  /** Um e-mail de redefinição por endereço a cada 60 s. */
  redefinicaoEmail: { prefixo: "redefinicao:email", maximo: 1, janelaSegundos: 60 },
} satisfies Record<string, RegraLimite>;

export const MENSAGEM_MUITAS_TENTATIVAS = "Muitas tentativas. Aguarde alguns minutos e tente novamente.";

/** E-mail/IP entram como hash para não guardar dado pessoal no contador. */
export const chaveLimite = (regra: RegraLimite, valor: string) =>
  `${regra.prefixo}:${tokenHash(valor.trim().toLowerCase())}`;

export const erroMuitasTentativas = () =>
  ErroPersonalizado.criar({ mensagem: MENSAGEM_MUITAS_TENTATIVAS, status: StatusErro.erroMuitasTentativas });

export async function limiteAtingido(gateway: LimiteTentativasGateway, regra: RegraLimite, valor: string) {
  return (await gateway.contar(chaveLimite(regra, valor), regra.janelaSegundos)) >= regra.maximo;
}

/** Registra a tentativa e indica se ela passou do limite da janela. */
export async function registrarTentativa(gateway: LimiteTentativasGateway, regra: RegraLimite, valor: string) {
  return (await gateway.registrar(chaveLimite(regra, valor), regra.janelaSegundos)) > regra.maximo;
}

export const limparTentativas = (gateway: LimiteTentativasGateway, regra: RegraLimite, valor: string) =>
  gateway.limpar(chaveLimite(regra, valor), regra.janelaSegundos);
