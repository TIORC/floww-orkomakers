import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

// A tipagem gerada do banco ainda não inclui colaboradores_importados.
const db = supabase as unknown as SupabaseClient<any>;

export type UsuarioLogado = {
  email: string;
  nome: string;
  nomeCompleto: string;
  setor: string;
  fotoUrl: string | null;
  acessoMaster: boolean;
  nivelAcesso: string;
  ouvidor: boolean;
  cargo: string;
  cargoVisivel: string;
  gestorDiretoEmail: string;
};

// Só a Ouvidora atual pode transferir o cargo de Ouvidor.
export function podeTransferirOuvidor(usuario: UsuarioLogado | null | undefined) {
  return Boolean(usuario?.ouvidor);
}

// Perfis que podem ler, editar e desligar colaboradores: Desenvolvedor do Sistema ou Administrador.
const REGRA_PERFIL_GESTAO = /desenvolvedor do sistema|administrador/i;

// Quem pode gerenciar colaboradores (desligar, desativar, editar): conta master, papel de acesso
// Desenvolvedor do Sistema / Administrador, ou cargo com esses nomes (regra antiga, mantida).
export function podeGerenciarColaboradores(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "desenvolvedor" ||
    usuario.nivelAcesso === "administrador" ||
    REGRA_PERFIL_GESTAO.test(usuario.cargoVisivel) ||
    REGRA_PERFIL_GESTAO.test(usuario.cargo)
  );
}

// Nomes (sem acento, minúsculos) de quem pode desligar e desativar colaboradores, além da conta master.
const NOMES_PODE_DESLIGAR = ["cleo barros", "yasmin pires"];

function normalizarNome(valor: string) {
  return valor.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// Desligar e desativar (e reverter essas situações): só a conta master (TI Maracas), a Yasmin e a Cléo.
export function podeDesligarColaboradores(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    NOMES_PODE_DESLIGAR.includes(normalizarNome(usuario.nomeCompleto)) ||
    NOMES_PODE_DESLIGAR.includes(normalizarNome(usuario.nome))
  );
}

// Menu RH (relatórios, recrutamento, configurações...): só Desenvolvedor do Sistema e Administradores.
export function podeVerMenuRH(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "desenvolvedor" ||
    usuario.nivelAcesso === "administrador"
  );
}

// Programação de Férias: todos, menos Visitantes (nível "convidado").
export function podeVerProgramacaoFerias(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return usuario.acessoMaster || usuario.nivelAcesso !== "convidado";
}

// Solicitar férias pelo calendário: por enquanto é uma demonstração, só para o Desenvolvedor do Sistema.
export function podeSolicitarFeriasDemo(usuario: UsuarioLogado | null | undefined) {
  return usuario?.nivelAcesso === "desenvolvedor";
}

// Programar férias: só Gestores e Administradores (e o Desenvolvedor do Sistema, para demonstração).
// Programar não efetiva as férias. Colaboradores e Visitantes só veem o próprio calendário.
export function podeProgramarFerias(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "gestor" ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Ver a lista de feriados cadastrados (manual): Gestores, Administradores, Desenvolvedor do Sistema e conta master.
// Colaboradores e Visitantes não veem essa lista.
export function podeVerFeriadosCadastrados(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "gestor" ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Cadastrar, alterar e remover feriados: RH (administradores) e conta master / Desenvolvedor do Sistema.
export function podeGerenciarFeriados(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Banco de Horas: editar e importar espelhos, e ver as horas de todos. Mesma regra da função pode_gerir_banco_de_horas
// no banco. Os demais (gestores, colaboradores) veem só as próprias horas, somente leitura.
export function podeGerenciarBancoDeHoras(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return usuario.nivelAcesso === "administrador" || usuario.nivelAcesso === "desenvolvedor";
}

// Backup do banco de horas e "Zerar mês": só a Yasmin e a Cléo (RH). Vale o e-mail da conta, o mesmo que a função
// zerar_mes_banco_de_horas confere no banco. Se a lista mudar, mude nas duas.
const EMAILS_PODE_ZERAR_BANCO = [
  "timaracas@orcoma.com.br",
  "yasmin.pires@orcoma.com.br",
  "cleo@orcoma.com.br",
];

export function podeZerarBancoDeHoras(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return EMAILS_PODE_ZERAR_BANCO.includes(usuario.email.trim().toLowerCase());
}

// Logs do Sistema (Departamento Desenvolvimento): só a conta TI Maracas. O banco confere a mesma regra em
// pode_ver_logs_sistema.
export function podeVerLogsSistema(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return usuario.email.trim().toLowerCase() === "timaracas@orcoma.com.br";
}

// Carregar mídias (banners) na Academy: só o Desenvolvedor do Sistema (conta TI Maracas).
// O servidor confere a mesma regra em src/lib/academy-banners.functions.ts.
export function podeGerenciarBanners(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return usuario.nivelAcesso === "desenvolvedor";
}

// Cadastrar cursos na Academy: RH (Administrador), Social Media e Desenvolvedor do Sistema.
// O banco confere a mesma regra em public.pode_gerir_academy().
export function podeGerirAcademy(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor" ||
    /social media|recursos humanos/i.test(usuario.setor)
  );
}

// Gerenciar vagas (excluir e fechar): mesmo critério de feriados (RH/administradores, conta master e Desenvolvedor do Sistema).
export function podeGerenciarVagas(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Aprovar ou recusar avisos da equipe: Gestores, Administradores e o Desenvolvedor do Sistema (demonstração).
export function podeAprovarAvisos(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "gestor" ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Excluir inscrições de candidatos (com foto e currículo): só o Desenvolvedor do Sistema. O banco confere pelo papel protegido.
export function podeExcluirCandidaturas(usuario: UsuarioLogado | null | undefined) {
  return usuario?.nivelAcesso === "desenvolvedor";
}

// Excluir processo seletivo (a vaga, com as inscrições): RH (administradores), conta master e Desenvolvedor do Sistema.
export function podeExcluirProcessosSeletivos(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Excluir a própria solicitação de aviso: só Administradores e Desenvolvedor do Sistema. O banco confere pelo papel protegido.
export function podeExcluirSolicitacoesAvisos(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Desconsiderar a própria solicitação de aviso: só Gestores (líderes), e só quem não pode excluir.
// Não apaga o aviso, apenas tira da lista do próprio líder.
export function podeDesconsiderarSolicitacoesAvisos(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return !podeExcluirSolicitacoesAvisos(usuario) && usuario.nivelAcesso === "gestor";
}

// Desenvolvedor do Sistema e Administradores veem todos os setores; Gestores e Colaboradores, só o próprio.
export function podeVerTodosOsSetores(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "desenvolvedor" ||
    usuario.nivelAcesso === "administrador"
  );
}

// Renomear cargo (o nome que aparece no descritivo e no arquivo): Desenvolvedor do Sistema e Administradores.
// O banco confere a mesma regra em renomear_cargo (seguranca_administracao).
export function podeRenomearCargo(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// Quem pode anunciar promoção de colaborador: só Desenvolvedor do Sistema e Administradores.
export function podeAnunciarPromocao(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "desenvolvedor" ||
    usuario.nivelAcesso === "administrador"
  );
}

// Excluir o descritivo de um cargo: só Administradores e Desenvolvedor do Sistema (conta master incluída).
// O banco confere o mesmo pelo papel protegido (seguranca_administracao) na edição de cargos.
export function podeExcluirDescritivoCargo(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}

// "Comunicar Meu Time": só gestores, para os próprios liderados diretos.
export function podeComunicarTime(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return usuario.nivelAcesso === "gestor";
}

// Excluir o cargo inteiro (com as senioridades) pela tela Descritivo de Cargos: Administradores e Desenvolvedor do Sistema.
export function podeExcluirCargo(usuario: UsuarioLogado | null | undefined) {
  return podeExcluirDescritivoCargo(usuario);
}

// Quem pode alterar o papel de acesso das pessoas: Desenvolvedor do Sistema (conta mestre) ou Administrador.
export function podeAlterarPapeis(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "desenvolvedor" ||
    usuario.nivelAcesso === "administrador"
  );
}

// Busca o colaborador do usuário logado pelo e-mail da conta.
export function useUsuarioLogado() {
  return useQuery<UsuarioLogado | null>({
    queryKey: ["usuario-logado"],
    queryFn: async () => {
      const { data: authData } = await supabase.auth.getUser();
      const email = authData.user?.email;
      if (!email) return null;

      const { data, error } = await db
        .from("colaboradores_importados")
        .select(
          "nome, nome_completo, departamento, foto_url, acesso_master, nivel_acesso, ouvidor, cargo, cargo_visivel, gestor_direto_email",
        )
        .eq("email", email)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      return {
        email,
        nome: data.nome,
        nomeCompleto: data.nome_completo || data.nome,
        setor: data.departamento,
        fotoUrl: data.foto_url || null,
        acessoMaster: Boolean(data.acesso_master),
        nivelAcesso: data.nivel_acesso ?? "colaborador",
        ouvidor: Boolean(data.ouvidor),
        cargo: data.cargo ?? "",
        cargoVisivel: data.cargo_visivel ?? "",
        gestorDiretoEmail: data.gestor_direto_email ?? "",
      };
    },
  });
}

// Visão Gestor da tela inicial: Gestores, Administradores, Desenvolvedor do Sistema e conta master.
export function podeVerVisaoGestor(usuario: UsuarioLogado | null | undefined) {
  if (!usuario) return false;
  return (
    usuario.acessoMaster ||
    usuario.nivelAcesso === "gestor" ||
    usuario.nivelAcesso === "administrador" ||
    usuario.nivelAcesso === "desenvolvedor"
  );
}
