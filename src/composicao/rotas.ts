import { CadastrarUsuarioRota } from "../infra/api/express/rotas/auth/cadastrarUsuario.express.route";
import { EncerrarSessaoRota } from "../infra/api/express/rotas/auth/encerrarSessao.express.route";
import { LoginUsuarioRota } from "../infra/api/express/rotas/auth/loginUsuario.express.route";
import { RedefinirSenhaRota } from "../infra/api/express/rotas/auth/redefinirSenha.express.route";
import { RenovarSessaoRota } from "../infra/api/express/rotas/auth/renovarSessao.express.route";
import { SolicitarRedefinicaoSenhaRota } from "../infra/api/express/rotas/auth/solicitarRedefinicaoSenha.express.route";
import { BuscarCadastroGlobalRota } from "../infra/api/express/rotas/cadastros/buscarCadastroGlobal.express.route";
import { ListarClientesRota } from "../infra/api/express/rotas/cadastros/listarClientes.express.route";
import { ListarFuncionariosRota } from "../infra/api/express/rotas/cadastros/listarFuncionarios.express.route";
import { SalvarCadastroGlobalRota } from "../infra/api/express/rotas/cadastros/salvarCadastroGlobal.express.route";
import { SalvarClientesRota } from "../infra/api/express/rotas/cadastros/salvarClientes.express.route";
import { SalvarFuncionariosRota } from "../infra/api/express/rotas/cadastros/salvarFuncionarios.express.route";
import { AtualizarEmpresaRota } from "../infra/api/express/rotas/empresa/atualizarEmpresa.express.route";
import { CadastrarEmpresaRota } from "../infra/api/express/rotas/empresa/cadastrarEmpresa.express.route";
import { ListarEmpresasRota } from "../infra/api/express/rotas/empresa/listarEmpresas.express.route";
import { ConsultarEstoqueDisponivelRota } from "../infra/api/express/rotas/estoque/consultarEstoqueDisponivel.express.route";
import { HealthRota } from "../infra/api/express/rotas/health/health.express.route";
import { ObterImagemProxyRota } from "../infra/api/express/rotas/imagens/obterImagemProxy.express.route";
import { CompartilharPacoteRota } from "../infra/api/express/rotas/pacote/compartilharPacote.express.route";
import { RevogarPacoteRota } from "../infra/api/express/rotas/pacote/revogarPacote.express.route";
import { BuscarPacotePublicoRota } from "../infra/api/express/rotas/publico/buscarPacotePublico.express.route";
import { BuscarRelatorioPublicoRota } from "../infra/api/express/rotas/publico/buscarRelatorioPublico.express.route";
import { AtualizarRelatorioRota } from "../infra/api/express/rotas/relatorio/atualizarRelatorio.express.route";
import { BuscarRelatorioRota } from "../infra/api/express/rotas/relatorio/buscarRelatorio.express.route";
import { CadastrarRelatorioRota } from "../infra/api/express/rotas/relatorio/cadastrarRelatorio.express.route";
import { CompartilharRelatorioRota } from "../infra/api/express/rotas/relatorio/compartilharRelatorio.express.route";
import { ExcluirRelatorioRota } from "../infra/api/express/rotas/relatorio/excluirRelatorio.express.route";
import { ListarPastasRelatoriosRota } from "../infra/api/express/rotas/relatorio/listarPastasRelatorios.express.route";
import { ListarRelatoriosRota } from "../infra/api/express/rotas/relatorio/listarRelatorios.express.route";
import { ListarRelatoriosDiariosRota } from "../infra/api/express/rotas/relatorio/listarRelatoriosDiarios.express.route";
import { ListarRelatoriosSemanaisRota } from "../infra/api/express/rotas/relatorio/listarRelatoriosSemanais.express.route";
import { RevogarCompartilhamentoRelatorioRota } from "../infra/api/express/rotas/relatorio/revogarCompartilhamentoRelatorio.express.route";
import type { Rotas } from "../infra/api/express/rotas/rotas";
import { GerarUrlUploadRota } from "../infra/api/express/rotas/upload/gerarUrlUpload.express.route";
import { ExcluirUsuarioRota } from "../infra/api/express/rotas/usuario/excluirUsuario.express.route";
import { ListarUsuariosRota } from "../infra/api/express/rotas/usuario/listarUsuarios.express.route";
import { ListarUsuariosPendentesRota } from "../infra/api/express/rotas/usuario/listarUsuariosPendentes.express.route";
import { ValidarUsuarioRota } from "../infra/api/express/rotas/usuario/validarUsuario.express.route";
import type { MiddlewaresAcesso } from "../middlewares/express/acesso";
import type { CasosDeUso } from "./casos";

/**
 * Ordem de registro = ordem de matching do Express. Caminhos fixos de /relatorios
 * (pastas, semanais, diarios, semanais/compartilhar) ficam antes de /relatorios/:id.
 */
export function criarRotas(casos: CasosDeUso, acesso: MiddlewaresAcesso): Rotas[] {
  const { leitura, escrita, admin } = acesso;

  return [
    HealthRota.criar(),
    ObterImagemProxyRota.criar(casos.imagem.obterImagemProxy),

    CadastrarUsuarioRota.criar(casos.auth.cadastrarUsuario),
    LoginUsuarioRota.criar(casos.auth.loginUsuario),
    RenovarSessaoRota.criar(casos.auth.renovarSessao),
    EncerrarSessaoRota.criar(casos.auth.encerrarSessao),
    SolicitarRedefinicaoSenhaRota.criar(casos.auth.solicitarRedefinicaoSenha),
    RedefinirSenhaRota.criar(casos.auth.redefinirSenha),

    ListarUsuariosRota.criar(casos.usuario.listarUsuarios, admin),
    ListarUsuariosPendentesRota.criar(casos.usuario.listarUsuariosPendentes, admin),
    ValidarUsuarioRota.criar(casos.usuario.validarUsuario, admin),
    ExcluirUsuarioRota.criar(casos.usuario.excluirUsuario, admin),

    ListarEmpresasRota.criar(casos.empresa.listarEmpresas, leitura),
    CadastrarEmpresaRota.criar(casos.empresa.cadastrarEmpresa, admin),
    AtualizarEmpresaRota.criar(casos.empresa.atualizarEmpresa, admin),

    BuscarCadastroGlobalRota.criar(casos.cadastros.buscarCadastroGlobal, leitura),
    SalvarCadastroGlobalRota.criar(casos.cadastros.salvarCadastroGlobal, admin),
    ListarFuncionariosRota.criar(casos.cadastros.listarFuncionarios, leitura),
    SalvarFuncionariosRota.criar(casos.cadastros.salvarFuncionarios, admin),
    ListarClientesRota.criar(casos.cadastros.listarClientes, leitura),
    SalvarClientesRota.criar(casos.cadastros.salvarClientes, admin),

    GerarUrlUploadRota.criar(casos.upload.gerarUrlUpload, escrita),
    CadastrarRelatorioRota.criar(casos.relatorio.cadastrarRelatorio, escrita),
    ConsultarEstoqueDisponivelRota.criar(casos.estoque.consultarEstoqueDisponivel, leitura),

    ListarRelatoriosRota.criar(casos.relatorio.listarRelatorios, leitura),
    ListarPastasRelatoriosRota.criar(casos.relatorio.listarPastasRelatorios, leitura),
    ListarRelatoriosSemanaisRota.criar(casos.relatorio.listarRelatoriosSemanais, leitura),
    ListarRelatoriosDiariosRota.criar(casos.relatorio.listarRelatoriosDiarios, leitura),
    CompartilharPacoteRota.criar(casos.pacote.compartilharPacote, escrita),
    RevogarPacoteRota.criar(casos.pacote.revogarPacote, escrita),

    BuscarRelatorioRota.criar(casos.relatorio.buscarRelatorio, leitura),
    AtualizarRelatorioRota.criar(casos.relatorio.atualizarRelatorio, admin),
    ExcluirRelatorioRota.criar(casos.relatorio.excluirRelatorio, admin),
    CompartilharRelatorioRota.criar(casos.relatorio.compartilharRelatorio, escrita),
    RevogarCompartilhamentoRelatorioRota.criar(casos.relatorio.revogarCompartilhamentoRelatorio, escrita),

    BuscarRelatorioPublicoRota.criar(casos.relatorio.buscarRelatorioPublico),
    BuscarPacotePublicoRota.criar(casos.pacote.buscarPacotePublico),
  ];
}
