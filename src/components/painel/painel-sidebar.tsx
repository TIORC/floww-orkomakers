import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from "react";

import { useRegistrarPresenca } from "@/lib/presenca";
import {
  podeGerirAcademy,
  podeVerLogsSistema,
  podeVerMenuRH,
  podeVerProgramacaoFerias,
  podeVerVisaoGestor,
  useUsuarioLogado,
} from "@/hooks/use-usuario-logado";
import {
  BadgeDollarSign,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  Clock,
  CalendarOff,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  GraduationCap,
  HeartHandshake,
  Home,
  LayoutDashboard,
  History,
  Megaphone,
  Menu,
  MessageSquareText,
  Settings,
  GitFork,
  ShieldAlert,
  ShoppingBag,
  Smile,
  Store,
  Sparkles,
  TrendingUp,
  UserMinus,
  UserSearch,
  UsersRound,
  Zap,
  ScrollText,
  SearchCheck,
  Hourglass,
  type LucideIcon,
} from "lucide-react";

// `to` ausente = funcionalidade ainda não desenvolvida (aparece desabilitada).
// `filhos` = submenu que abre ao lado do item.
type ItemMenu = { label: string; icon: LucideIcon; to?: string; filhos?: ItemMenu[]; somenteGestao?: boolean };
type Secao = { titulo: string; icone: LucideIcon; itens: ItemMenu[] };

const SECOES_PRINCIPAIS: Secao[] = [
  {
    titulo: "Desempenho & Evolução",
    icone: TrendingUp,
    itens: [
      { label: "Avaliações", icon: ClipboardCheck, to: "/avaliacoes" },
      { label: "Feedback's", icon: MessageSquareText, to: "/feedbacks" },
      {
        label: "Planos de Desenvolvimento",
        icon: CalendarClock,
        to: "/planos-desenvolvimento",
        filhos: [
          {
            label: "Meus Planos de Desenvolvimento",
            icon: CalendarClock,
            to: "/planos-desenvolvimento",
          },
          // Só Gestores para cima.
          {
            label: "Gestão dos Planos de Desenvolvimento",
            icon: Settings,
            to: "/planos-desenvolvimento/gestao",
            somenteGestao: true,
          },
        ],
      },
      { label: "Reuniões 1:1", icon: UsersRound, to: "/reunioes-1-1" },
    ],
  },
  {
    titulo: "Clima e Engajamento",
    icone: Sparkles,
    itens: [
      { label: "Comunicados", icon: Megaphone, to: "/comunicados" },
      {
        label: "Gamificação",
        icon: Sparkles,
        to: "/gamificacao",
        filhos: [{ label: "Histórico", icon: History, to: "/gamificacao/historico" }],
      },
      { label: "Reconhecimentos", icon: HeartHandshake, to: "/reconhecimentos" },
    ],
  },
  {
    titulo: "Shop",
    icone: ShoppingBag,
    itens: [
      { label: "Catálogo", icon: ShoppingBag, to: "/catalogo" },
      { label: "Histórico", icon: History, to: "/shop/historico" },
      // Só Gestores, Administradores e Desenvolvedor do Sistema. Sem `to` até a tela existir.
      { label: "Administração do Shop", icon: Store, somenteGestao: true },
    ],
  },
  {
    titulo: "Teste DISC",
    icone: SearchCheck,
    itens: [{ label: "Teste DISC", icon: SearchCheck, to: "/teste-disc" }],
  },
];

const SECOES_DEPARTAMENTO_PESSOAL: Secao[] = [
  {
    titulo: "Horas extras e horas faltas",
    icone: Clock,
    itens: [{ label: "Horas extras e horas faltas", icon: Clock, to: "/horas-extras-faltas" }],
  },
  {
    titulo: "Banco de Horas",
    icone: Hourglass,
    itens: [{ label: "Banco de Horas", icon: Hourglass, to: "/banco-de-horas" }],
  },
  {
    titulo: "Programação de Férias",
    icone: CalendarDays,
    itens: [{ label: "Programação de Férias", icon: CalendarDays, to: "/programacao-ferias" }],
  },
  {
    titulo: "Feriados",
    icone: CalendarOff,
    itens: [{ label: "Feriados", icon: CalendarOff, to: "/feriados" }],
  },
];

// Telas do Departamento Pessoal que só aparecem para quem não é Visitante.
const TITULOS_SO_COM_ACESSO = ["Programação de Férias", "Feriados"];

// Departamento Desenvolvimento: só a conta TI Maracas vê (a regra fica em podeVerLogsSistema).
const SECOES_DESENVOLVIMENTO: Secao[] = [
  {
    titulo: "Logs do Sistema",
    icone: ScrollText,
    itens: [{ label: "Logs do Sistema", icon: ScrollText, to: "/logs-do-sistema" }],
  },
];

const SECOES_ACADEMY: Secao[] = [
  {
    titulo: "Academy",
    icone: LayoutDashboard,
    itens: [
      { label: "Academy", icon: LayoutDashboard, to: "/academy" },
      { label: "Cursos", icon: GraduationCap, to: "/cursos" },
    ],
  },
];

// Gestão da Academy: aparece abaixo do Academy para RH, Social Media e Desenvolvedor do Sistema.
const SECAO_GESTAO_ACADEMY: Secao = {
  titulo: "Gestão Academy",
  icone: GraduationCap,
  itens: [{ label: "Gestão Academy", icon: Settings, to: "/gestao-academy" }],
};

const SECOES_RH: Secao[] = [
  {
    titulo: "Relatórios e Pesquisas",
    icone: FileSearch,
    itens: [
      { label: "Relatórios Gerais", icon: BarChart3, to: "/relatorios-gerais" },
      { label: "Relatório de Férias", icon: CalendarDays, to: "/relatorio-ferias" },
      { label: "Relatório DISC", icon: FileSearch, to: "/relatorio-disc" },
      { label: "Pesquisa de Satisfação", icon: Smile, to: "/pesquisa-satisfacao" },
      { label: "Pesquisa Rápida", icon: Zap, to: "/pesquisa-rapida" },
      { label: "Super Pesquisa", icon: ClipboardList, to: "/super-pesquisa" },
      { label: "Pesquisa de Engajamento", icon: UsersRound, to: "/pesquisa-engajamento" },
      { label: "Pesquisa de Desligamento", icon: UserMinus, to: "/pesquisa-desligamento" },
      {
        label: "Mapeamento de Riscos Psicossociais",
        icon: ShieldAlert,
        to: "/mapeamento-riscos-psicossociais",
      },
    ],
  },
  {
    titulo: "Recrutamento & Seleção",
    icone: BriefcaseBusiness,
    itens: [
      { label: "Vagas", icon: BriefcaseBusiness, to: "/vagas" },
      { label: "Processos Seletivos", icon: UserSearch, to: "/processos-seletivos" },
    ],
  },
  {
    titulo: "Gestão dos Feedbacks",
    icone: MessageSquareText,
    itens: [{ label: "Gestão dos Feedbacks", icon: Settings }],
  },
  {
    titulo: "Planos de Carreira",
    icone: GitFork,
    itens: [{ label: "Plano de Carreira em Y", icon: GitFork, to: "/planos-carreira" }],
  },
  {
    titulo: "Configurações",
    icone: Settings,
    itens: [
      { label: "Setores", icon: Building2, to: "/setores" },
      { label: "Cargos & Salários", icon: BadgeDollarSign, to: "/cargos-salarios" },
      { label: "Descritivo de Cargos", icon: ScrollText, to: "/descritivo-cargos" },
      { label: "Cadastros e Desligamentos", icon: UsersRound, to: "/cadastro-desligamento" },
    ],
  },
];

// Gestores veem só o relatório de férias da própria equipe (quem não tem o menu de RH completo).
const SECOES_GESTOR_FERIAS: Secao[] = [
  {
    titulo: "Férias da equipe",
    icone: CalendarDays,
    itens: [{ label: "Relatório de Férias", icon: CalendarDays, to: "/relatorio-ferias" }],
  },
];

// Mesmo estilo para todos os links do menu, com ou sem submenu.
const LINK_BASE =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold transition-colors";
const ITEM_BASE = "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium";

// Todos os links da seção, incluindo os de submenus, para destacar a seção certa.
function linksDaSecao(itens: ItemMenu[]): string[] {
  return itens
    .flatMap((item) => [item.to, ...linksDaSecao(item.filhos ?? [])])
    .filter((to): to is string => Boolean(to));
}

function ItemMenuView({ item }: { item: ItemMenu }) {
  const Icon = item.icon;
  const caminho = useLocation({ select: (local) => local.pathname });
  const temFilhos = (item.filhos?.length ?? 0) > 0;
  const ativo = item.to === caminho;

  const conteudo = item.to ? (
    <Link
      to={item.to}
      className={`${ITEM_BASE} text-panel-text hover:bg-panel-active/50 hover:text-foreground`}
      activeProps={{ className: "bg-panel-active font-semibold text-brand" }}
    >
      <Icon className="size-4 shrink-0 text-panel-label" aria-hidden />
      <span className="flex-1">{item.label}</span>
      {temFilhos ? <ChevronRight className="size-4 shrink-0 text-panel-label" aria-hidden /> : null}
    </Link>
  ) : (
    <span aria-disabled="true" className={`${ITEM_BASE} cursor-not-allowed text-panel-text/50`}>
      <Icon className="size-4 shrink-0 text-panel-label/50" aria-hidden />
      {item.label}
    </span>
  );

  if (!temFilhos) return conteudo;

  return (
    <div className="group/sub relative">
      {conteudo}
      <div className="absolute left-full top-0 z-30 hidden pl-2 group-hover/sub:block group-focus-within/sub:block">
        <ul className="relative grid w-64 rounded-xl border border-panel-active bg-panel p-1.5 shadow-xl before:absolute before:-left-2 before:top-0 before:h-full before:w-2 before:content-['']">
          {item.filhos?.map((filho) => (
            <li key={filho.label}>
              <ItemMenuView item={filho} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Remove os itens (e submenus) que o usuário não pode ver.
function filtrarItens(itens: ItemMenu[], verGestao: boolean): ItemMenu[] {
  return itens
    .filter((item) => !item.somenteGestao || verGestao)
    .map((item) => (item.filhos ? { ...item, filhos: filtrarItens(item.filhos, verGestao) } : item));
}

function MenuSecao({ secao, verGestao }: { secao: Secao; verGestao: boolean }) {
  const itensVisiveis = filtrarItens(secao.itens, verGestao);
  const Icone = secao.icone;
  const caminho = useLocation({ select: (local) => local.pathname });
  // A seção fica destacada quando a página atual é um dos seus itens
  const ativa = linksDaSecao(secao.itens).includes(caminho);
  // O submenu é `fixed` (não é cortado pela rolagem do menu) e fica ao lado do botão da seção
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null);
  const liRef = useRef<HTMLLIElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  function abrir() {
    const rect = liRef.current?.getBoundingClientRect();
    if (rect) setPosicao({ top: rect.top, left: rect.right });
  }

  function fecharSeFocoSaiu(evento: FocusEvent<HTMLLIElement>) {
    const destino = evento.relatedTarget;
    if (destino instanceof Node && liRef.current?.contains(destino)) return;
    setPosicao(null);
  }

  // Ao rolar o menu ou redimensionar a janela, fecha o submenu para não ficar desalinhado
  useEffect(() => {
    if (!posicao) return;
    const fechar = () => setPosicao(null);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [posicao]);

  // Se o submenu passar do fim da tela, sobe um pouco para caber
  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup || !posicao) return;
    const topo = Math.max(8, Math.min(posicao.top, window.innerHeight - popup.offsetHeight - 8));
    if (topo !== posicao.top) setPosicao({ ...posicao, top: topo });
  }, [posicao]);

  return (
    <li
      ref={liRef}
      onMouseEnter={abrir}
      onMouseLeave={() => setPosicao(null)}
      onFocus={abrir}
      onBlur={fecharSeFocoSaiu}
    >
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={posicao !== null}
        className={`${LINK_BASE} w-full text-left hover:bg-panel-active/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${ativa ? "bg-panel-active text-brand" : "text-panel-text"}`}
      >
        <Icone className="size-4 shrink-0" aria-hidden />
        <span className="flex-1">{secao.titulo}</span>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
      </button>
      {posicao && (
        <div
          ref={popupRef}
          className="fixed z-30 pl-2"
          style={{ top: posicao.top, left: posicao.left }}
        >
          <ul className="relative grid w-64 rounded-xl border border-panel-active bg-panel p-1.5 shadow-xl before:absolute before:-left-2 before:top-0 before:h-full before:w-2 before:content-['']">
            {itensVisiveis.map((item) => (
              <li key={item.label}>
                <ItemMenuView item={item} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export function PainelSidebar() {
  const caminho = useLocation({ select: (local) => local.pathname });
  const inicioAtivo = caminho === "/";
  const { data: usuario } = useUsuarioLogado();
  const mostrarRH = podeVerMenuRH(usuario);
  const verGestao = podeVerVisaoGestor(usuario);
  useRegistrarPresenca();
  // Abaixo de `lg` o menu vira uma gaveta: começa fechada e fecha ao trocar de página.
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    setAberto(false);
  }, [caminho]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Abrir menu"
        aria-expanded={aberto}
        className="fixed left-3 top-3 z-40 flex size-10 items-center justify-center rounded-lg border border-panel-active bg-panel text-white shadow lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </button>
      {aberto && (
        <div
          aria-hidden
          onClick={() => setAberto(false)}
          className="fixed inset-0 z-[45] bg-black/60 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 max-w-[85vw] shrink-0 flex-col border-r border-panel-active bg-panel transition-transform duration-200 lg:sticky lg:top-0 lg:z-30 lg:max-w-none lg:translate-x-0 lg:self-start ${
          aberto ? "translate-x-0" : "invisible -translate-x-full lg:visible"
        }`}
      >
        <div className="flex shrink-0 justify-center px-4 py-4">
          <img
            src="/images/logo-orcoma-floww.png"
            alt="Orcoma Floww"
            className="h-[4.5rem] w-auto max-w-full object-contain"
          />
        </div>
        <nav
          aria-label="Menu principal"
          onClick={(evento) => {
            if ((evento.target as HTMLElement).closest("a")) setAberto(false);
          }}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-2 pb-6"
        >
          <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-panel-label">
            Principal
          </p>
          <ul className="mt-3 grid gap-1.5">
            <li>
              <Link
                to="/"
                className={`${LINK_BASE} hover:bg-panel-active/50 ${inicioAtivo ? "bg-panel-active text-brand" : "text-panel-text"}`}
              >
                <Home className="size-4 shrink-0" aria-hidden />
                Início
              </Link>
            </li>
            {SECOES_PRINCIPAIS.map((secao) => (
              <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
            ))}
          </ul>

          <p className="flex items-center gap-1.5 px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-panel-label">
            <GraduationCap className="size-3.5" aria-hidden />
            Academy
          </p>
          <ul className="mt-3 grid gap-1.5">
            {SECOES_ACADEMY.map((secao) => (
              <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
            ))}
            {podeGerirAcademy(usuario) && <MenuSecao secao={SECAO_GESTAO_ACADEMY} verGestao={verGestao} />}
          </ul>

          {mostrarRH && (
            <>
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-panel-label">
                RH
              </p>
              <ul className="mt-3 grid gap-1.5">
                {SECOES_RH.map((secao) => (
                  <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
                ))}
              </ul>
            </>
          )}

          {verGestao && !mostrarRH && (
            <ul className="mt-3 grid gap-1.5">
              {SECOES_GESTOR_FERIAS.map((secao) => (
                <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
              ))}
            </ul>
          )}

          <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-panel-label">
            Departamento Pessoal
          </p>
          <ul className="mt-3 grid gap-1.5">
            {SECOES_DEPARTAMENTO_PESSOAL.filter(
              (secao) =>
                !TITULOS_SO_COM_ACESSO.includes(secao.titulo) || podeVerProgramacaoFerias(usuario),
            ).map((secao) => (
              <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
            ))}
          </ul>

          {podeVerLogsSistema(usuario) && (
            <>
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-panel-label">
                Departamento Desenvolvimento
              </p>
              <ul className="mt-3 grid gap-1.5">
                {SECOES_DESENVOLVIMENTO.map((secao) => (
                  <MenuSecao key={secao.titulo} secao={secao} verGestao={verGestao} />
                ))}
              </ul>
            </>
          )}
        </nav>
      </aside>
    </>
  );
}
