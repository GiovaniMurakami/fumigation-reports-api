type ErroParametros = {
  mensagem: string;
  status: number;
  /** Detalhes de validação (ex.: fieldErrors do Zod). */
  erros?: unknown;
  /** Campos extras mesclados ao corpo da resposta. */
  extra?: Record<string, unknown>;
};

export class ErroPersonalizado extends Error {
  public status: number;
  public erros?: unknown;
  public extra?: Record<string, unknown>;

  private constructor({ mensagem, status, erros, extra }: ErroParametros) {
    super(mensagem || "Erro interno do servidor");
    this.status = status || 500;
    this.erros = erros;
    this.extra = extra;
    Object.setPrototypeOf(this, ErroPersonalizado.prototype);
  }

  public static criar(parametros: ErroParametros): ErroPersonalizado {
    return new ErroPersonalizado(parametros);
  }

  /** Corpo JSON da resposta: `{ mensagem }`, `{ mensagem, erros }` ou com campos extras. */
  public corpoResposta() {
    return { mensagem: this.message, erros: this.erros, ...this.extra };
  }
}
