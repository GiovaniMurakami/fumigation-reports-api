import { CadastrarUsuario } from "../casosDeUso/auth/cadastrarUsuario";
import { EncerrarSessao } from "../casosDeUso/auth/encerrarSessao";
import { GerarSessao } from "../casosDeUso/auth/gerarSessao";
import { LoginUsuario } from "../casosDeUso/auth/loginUsuario";
import { RedefinirSenha } from "../casosDeUso/auth/redefinirSenha";
import { RenovarSessao } from "../casosDeUso/auth/renovarSessao";
import { SolicitarRedefinicaoSenha } from "../casosDeUso/auth/solicitarRedefinicaoSenha";
import { BuscarCadastroGlobal } from "../casosDeUso/cadastros/buscarCadastroGlobal";
import { ListarClientes } from "../casosDeUso/cadastros/listarClientes";
import { ListarFuncionarios } from "../casosDeUso/cadastros/listarFuncionarios";
import { SalvarCadastroGlobal } from "../casosDeUso/cadastros/salvarCadastroGlobal";
import { SalvarClientes } from "../casosDeUso/cadastros/salvarClientes";
import { SalvarFuncionarios } from "../casosDeUso/cadastros/salvarFuncionarios";
import { AtualizarEmpresa } from "../casosDeUso/empresa/atualizarEmpresa";
import { CadastrarEmpresa } from "../casosDeUso/empresa/cadastrarEmpresa";
import { ListarEmpresas } from "../casosDeUso/empresa/listarEmpresas";
import { ConsultarEstoqueDisponivel } from "../casosDeUso/estoque/consultarEstoqueDisponivel";
import { ObterImagemProxy } from "../casosDeUso/imagem/obterImagemProxy";
import { BuscarPacotePublico } from "../casosDeUso/pacote/buscarPacotePublico";
import { CompartilharPacote } from "../casosDeUso/pacote/compartilharPacote";
import { RevogarPacote } from "../casosDeUso/pacote/revogarPacote";
import { AtualizarRelatorio } from "../casosDeUso/relatorio/atualizarRelatorio";
import { BuscarRelatorio } from "../casosDeUso/relatorio/buscarRelatorio";
import { BuscarRelatorioPublico } from "../casosDeUso/relatorio/buscarRelatorioPublico";
import { CadastrarRelatorio } from "../casosDeUso/relatorio/cadastrarRelatorio";
import { CarregarRelatoriosFiltrados } from "../casosDeUso/relatorio/carregarRelatoriosFiltrados";
import { CompartilharRelatorio } from "../casosDeUso/relatorio/compartilharRelatorio";
import { ExcluirRelatorio } from "../casosDeUso/relatorio/excluirRelatorio";
import { GerarNumeroOs } from "../casosDeUso/relatorio/gerarNumeroOs";
import { ListarPastasRelatorios } from "../casosDeUso/relatorio/listarPastasRelatorios";
import { ListarRelatorios } from "../casosDeUso/relatorio/listarRelatorios";
import { ListarRelatoriosDiarios } from "../casosDeUso/relatorio/listarRelatoriosDiarios";
import { ListarRelatoriosSemanais } from "../casosDeUso/relatorio/listarRelatoriosSemanais";
import { NotificarCriacaoRelatorio } from "../casosDeUso/relatorio/notificarCriacaoRelatorio";
import { PurgarRelatoriosExpirados } from "../casosDeUso/relatorio/purgarRelatoriosExpirados";
import { RevogarCompartilhamentoRelatorio } from "../casosDeUso/relatorio/revogarCompartilhamentoRelatorio";
import { SerializadorRelatorio } from "../casosDeUso/relatorio/serializarRelatorio";
import { GerarUrlUpload } from "../casosDeUso/upload/gerarUrlUpload";
import { ExcluirUsuario } from "../casosDeUso/usuario/excluirUsuario";
import { ListarUsuarios } from "../casosDeUso/usuario/listarUsuarios";
import { ListarUsuariosPendentes } from "../casosDeUso/usuario/listarUsuariosPendentes";
import { ValidarUsuario } from "../casosDeUso/usuario/validarUsuario";
import type { Repositorios } from "./repositorios";
import type { Servicos } from "./servicos";

export function criarCasosDeUso(repos: Repositorios, servicos: Servicos) {
  const gerarSessao = GerarSessao.criar(repos.usuario);
  const serializador = SerializadorRelatorio.criar(servicos.armazenamento);
  const carregarRelatorios = CarregarRelatoriosFiltrados.criar(repos.relatorio);

  return {
    auth: {
      cadastrarUsuario: CadastrarUsuario.criar(repos.usuario, repos.limiteTentativas),
      loginUsuario: LoginUsuario.criar(repos.usuario, gerarSessao, repos.limiteTentativas),
      renovarSessao: RenovarSessao.criar(repos.usuario, gerarSessao),
      encerrarSessao: EncerrarSessao.criar(repos.usuario),
      solicitarRedefinicaoSenha: SolicitarRedefinicaoSenha.criar(repos.usuario, servicos.email, repos.limiteTentativas),
      redefinirSenha: RedefinirSenha.criar(repos.usuario),
    },
    usuario: {
      listarUsuarios: ListarUsuarios.criar(repos.usuario),
      listarUsuariosPendentes: ListarUsuariosPendentes.criar(repos.usuario),
      validarUsuario: ValidarUsuario.criar(repos.usuario),
      excluirUsuario: ExcluirUsuario.criar(repos.usuario),
    },
    empresa: {
      listarEmpresas: ListarEmpresas.criar(repos.empresa),
      cadastrarEmpresa: CadastrarEmpresa.criar(repos.empresa),
      atualizarEmpresa: AtualizarEmpresa.criar(repos.empresa),
    },
    cadastros: {
      buscarCadastroGlobal: BuscarCadastroGlobal.criar(repos.cadastro, servicos.armazenamento),
      salvarCadastroGlobal: SalvarCadastroGlobal.criar(repos.cadastro, servicos.armazenamento),
      listarFuncionarios: ListarFuncionarios.criar(repos.cadastro),
      salvarFuncionarios: SalvarFuncionarios.criar(repos.cadastro),
      listarClientes: ListarClientes.criar(repos.cadastro),
      salvarClientes: SalvarClientes.criar(repos.cadastro),
    },
    upload: {
      gerarUrlUpload: GerarUrlUpload.criar(servicos.armazenamento),
    },
    imagem: {
      obterImagemProxy: ObterImagemProxy.criar(servicos.armazenamento),
    },
    estoque: {
      consultarEstoqueDisponivel: ConsultarEstoqueDisponivel.criar(servicos.estoque),
    },
    relatorio: {
      cadastrarRelatorio: CadastrarRelatorio.criar({
        relatorioGateway: repos.relatorio,
        cadastroGateway: repos.cadastro,
        estoqueGateway: servicos.estoque,
        gerarNumeroOs: GerarNumeroOs.criar(repos.os),
        notificarCriacao: NotificarCriacaoRelatorio.criar(repos.empresa, repos.relatorio, servicos.email),
        serializador,
      }),
      listarRelatorios: ListarRelatorios.criar(carregarRelatorios, serializador),
      listarPastasRelatorios: ListarPastasRelatorios.criar(carregarRelatorios, servicos.armazenamento),
      listarRelatoriosSemanais: ListarRelatoriosSemanais.criar(carregarRelatorios),
      listarRelatoriosDiarios: ListarRelatoriosDiarios.criar(carregarRelatorios),
      buscarRelatorio: BuscarRelatorio.criar(repos.relatorio, serializador),
      atualizarRelatorio: AtualizarRelatorio.criar({
        relatorioGateway: repos.relatorio,
        estoqueGateway: servicos.estoque,
        serializador,
      }),
      excluirRelatorio: ExcluirRelatorio.criar(repos.relatorio, servicos.estoque),
      compartilharRelatorio: CompartilharRelatorio.criar(repos.relatorio),
      revogarCompartilhamentoRelatorio: RevogarCompartilhamentoRelatorio.criar(repos.relatorio),
      buscarRelatorioPublico: BuscarRelatorioPublico.criar(repos.relatorio, serializador),
      purgarRelatoriosExpirados: PurgarRelatoriosExpirados.criar(repos.relatorio),
    },
    pacote: {
      compartilharPacote: CompartilharPacote.criar(repos.relatorio, repos.pacote),
      revogarPacote: RevogarPacote.criar(repos.pacote, repos.relatorio),
      buscarPacotePublico: BuscarPacotePublico.criar(repos.pacote, repos.relatorio, servicos.armazenamento),
    },
  };
}

export type CasosDeUso = ReturnType<typeof criarCasosDeUso>;
