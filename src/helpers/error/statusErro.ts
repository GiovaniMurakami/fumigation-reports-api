export enum StatusErro {
  erroParametro = 400,
  erroNaoAutorizado = 401,
  erroProibido = 403,
  erroNaoEncontrado = 404,
  erroConflito = 409,
  erroArquivoGrande = 413,
  erroMuitasTentativas = 429,
  erroServidor = 500,
  erroGateway = 502,
  erroIndisponivel = 503,
}
