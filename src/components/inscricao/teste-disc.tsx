import { useState, type ReactNode } from "react";

/* =====================================================================
   TESTE DISC - 10.000 perguntas geradas por combinação (25 x 20 x 20)
   D = Executora (Vermelho) | I = Comunicadora (Amarelo)
   S = Planejadora (Verde)  | C = Analista (Azul)
   O mapeamento resposta -> perfil NUNCA aparece na tela durante o teste.
   Resultado: estimativa comportamental, não é laudo psicológico.
   ===================================================================== */

type Trait = "D" | "I" | "S" | "C";
type Mode = "most" | "least";
type Answer = { t: Trait; m: Mode };
type Option = { trait: Trait; text: string };
type Question = { id: number; text: string; ask: string; mode: Mode; options: Option[] };
type Scores = Record<Trait, number>;
type Stage = "intro" | "t1" | "t2" | "result";

// ---------- utilitários (PRNG com semente + embaralhar) ----------
const mulberry32 = (semente: number) => () => {
  let a = semente | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function pick<T>(r: () => number, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)] as T;
}

function shuffle<T>(r: () => number, arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

// ---------- banco de partes das PERGUNTAS ----------
const CTX: string[] = ["No trabalho,","Durante uma reunião,","Em um projeto em grupo,","Numa viagem com amigos,","Em casa, com a família,","Na faculdade,","Numa festa,","No meio de uma entrega importante,","Num dia comum de rotina,","Ao liderar uma equipe,","Ao ser novo em um grupo,","Numa fila longa,","Em um evento de networking,","Numa semana de muita pressão,","Ao organizar um evento,","Numa conversa com um colega,","Num treinamento,","Ao planejar o mês,","Em uma discussão de grupo,","Num momento de mudança,","Ao atender alguém,","Em um voluntariado,","Num fim de expediente,","Ao começar uma tarefa nova,","Numa decisão compartilhada,"];
const TRG: string[] = ["surge um imprevisto que ninguém esperava.","alguém propõe um jeito totalmente novo de fazer as coisas.","você percebe que o prazo foi antecipado.","dois colegas entram em desacordo na sua frente.","falta informação para decidir com segurança.","você recebe uma responsabilidade que não era sua.","um plano combinado começa a dar errado.","alguém pede sua ajuda de última hora.","você precisa apresentar uma ideia ao grupo.","um erro é descoberto depois de tudo pronto.","todos esperam que alguém tome a iniciativa.","o clima do ambiente fica tenso.","você é elogiado em público.","você recebe uma crítica que não esperava.","as regras mudam no meio do caminho.","um desconhecido precisa de orientação sua.","o ritmo do grupo está mais lento que o esperado.","surgem várias opções e nenhuma parece perfeita.","alguém questiona sua forma de trabalhar.","você tem pouco tempo e muita coisa para resolver."];
const ASK: string[] = ["Qual dessas reações é mais natural para você?","O que você tende a fazer?","Como você costuma agir?","Qual atitude mais se parece com a sua?","Qual seria seu primeiro movimento?","Que postura você assume, na prática?","Como você normalmente responde a isso?","Qual dessas opções descreve melhor seu jeito?","O que passa a ser sua prioridade?","Como pessoas próximas diriam que você reage?","Qual caminho você segue por instinto?","O que você faz quando ninguém diz o que fazer?","Que comportamento seu aparece primeiro?","Qual é a sua reação mais espontânea?","De que forma você costuma lidar com isso?","Qual resposta é a mais verdadeira no seu dia a dia?","O que você realmente faz, e não o que gostaria de fazer?","Como você age quando está no seu natural?","Qual dessas frases poderia ser sua?","Qual atitude você toma sem pensar muito?"];
const ASK_LEAST: string[] = ["Qual dessas atitudes MENOS combina com você?","Qual dessas reações é a MAIS distante do seu jeito?","Com qual dessas opções você MENOS se identifica?"];
export const TOTAL_QUESTIONS = CTX.length * TRG.length * ASK.length; // 10.000

// ---------- banco de RESPOSTAS (15 x 15 = 225 combinações por perfil) ----------
// Frases de comportamento neutras, sem palavras que denunciem o perfil e com o mesmo peso social.
// Cada alternativa é montada como "início + final", então os inícios e finais precisam combinar entre si.
const POOL: Record<Trait, { a: string[]; b: string[] }> = {
  D: {
    a: ["Costumo definir o próximo passo antes que o grupo termine a conversa","Prefiro resolver a questão ainda hoje, mesmo sem ter todas as informações","Escolho um caminho e ajusto o percurso conforme avanço","Costumo colocar o prazo na frente das demais preocupações","Quando algo trava, procuro desbloquear sem pedir muita opinião","Sigo com a meta, mesmo quando isso gera algum desconforto","Costumo ir direto à parte que mais importa para o resultado","Tomo a iniciativa de distribuir as tarefas quando percebo que ninguém o faz","Encaro a situação como um desafio a ser vencido o quanto antes","Prefiro acelerar uma decisão a deixá-la pendente por muito tempo","Costumo deixar de lado detalhes secundários para avançar","Ao receber uma pauta nova, começo a agir antes de planejar tudo","Em momentos de impasse, costumo indicar uma saída","Não me incomodo em assumir o controle quando o grupo hesita","Costumo medir o sucesso pelo que foi entregue"],
    b: ["e depois verifico se valeu a pena.","mesmo que alguém peça mais calma.","porque o tempo costuma ser o recurso mais escasso.","e sigo em frente mesmo se houver ruído.","sem perder muito tempo com justificativas.","pois a dúvida prolongada custa caro.","e ajusto o rumo quando os fatos pedirem.","mesmo que a decisão não agrade a todos.","e espero que os demais acompanhem o ritmo.","porque prefiro errar cedo a acertar tarde.","e cobro o andamento quando necessário.","pois o que importa é o que sai do papel.","e assumo o que vier depois disso.","sem muita cerimônia.","e deixo claro o próximo passo para todos."],
  },
  I: {
    a: ["Costumo perceber rápido o humor do grupo e reagir a ele","Gosto de compartilhar o que estou pensando enquanto a conversa acontece","Ao sentir um clima pesado, puxo assunto de outra natureza","Acredito que boas ideias surgem quando as pessoas se sentem à vontade","Costumo convidar colegas mais quietos a dar sua opinião","Tendo a transmitir empolgação com aquilo que proponho","Gosto de contar histórias para ilustrar o que quero dizer","Sinto prazer em apresentar ideias para um público","Quando o plano não está claro, deixo a conversa tomar forma","Costumo lembrar as pessoas do que já foi conquistado","Procuro manter um tom leve, mesmo em assuntos sérios","Quando alguém está desanimado, costumo buscar uma palavra de estímulo","Gosto de criar conexões entre pessoas que ainda não se conhecem","Muitas vezes improviso soluções a partir do que aparece na hora","Gosto quando a equipe fica animada para o próximo passo"],
    b: ["e isso costuma facilitar o restante da conversa.","mesmo que os detalhes ainda estejam em aberto.","pois acredito que o clima influencia o resultado.","e percebo que as pessoas se abrem mais assim.","para que ninguém fique de fora da discussão.","porque entusiasmo ajuda a manter o ritmo.","e isso costuma tornar a ideia mais fácil de entender.","sem precisar de muito preparo prévio.","pois confio que o caminho aparece no decorrer da conversa.","e isso costuma dar força para seguir adiante.","mesmo quando o assunto pede seriedade.","porque uma palavra certa muda o ânimo de alguém.","e isso costuma abrir oportunidades inesperadas.","sem me prender ao roteiro original.","e acompanho a empolgação com atenção."],
  },
  S: {
    a: ["Costumo observar a situação por um tempo antes de me posicionar","Prefiro manter a rotina que já funciona bem para a equipe","Quando alguém precisa de ajuda, costumo ser um dos primeiros a oferecer","Gosto de ouvir todas as opiniões antes de decidir","Costumo cumprir o que combinei, mesmo quando o prazo aperta","Quando surgem mudanças, prefiro apresentá-las aos poucos","Procuro entender o impacto de uma decisão sobre as pessoas envolvidas","Costumo ser paciente com quem está aprendendo algo novo","Acompanho o andamento das tarefas com regularidade","Prefiro uma solução conhecida a arriscar algo que ainda não testei","Costumo evitar conversas que possam criar desconforto no grupo","Quando há conflito, busco primeiro restabelecer a calma","Gosto de manter o clima de cooperação entre os colegas","Costumo seguir o ritmo do grupo para não causar atrito","Prefiro construir relações duradouras a conquistar resultados rápidos"],
    b: ["e só então dou minha contribuição.","mesmo que isso torne o processo um pouco mais lento.","pois acredito que estabilidade traz segurança.","e costumo levar em conta o que cada um sente.","sem deixar ninguém para trás.","porque mudanças bruscas costumam desgastar.","e isso ajuda a evitar surpresas desagradáveis.","pois cada pessoa tem o seu tempo.","e avisar com antecedência faz diferença para todos.","mesmo quando outra alternativa parece mais rápida.","para que o ambiente siga harmonioso.","porque tranquilidade favorece boas decisões.","e isso costuma fortalecer a confiança entre todos.","sem fazer alarde.","e acompanho os resultados com constância."],
  },
  C: {
    a: ["Costumo checar as informações antes de tomar uma posição","Gosto de entender a lógica por trás de cada procedimento","Quando algo não bate, procuro a origem do problema","Costumo comparar alternativas com critérios bem definidos","Prefiro seguir um padrão testado a improvisar","Anoto dados e observações para consultar depois","Costumo revisar o trabalho antes de entregá-lo","Peço esclarecimentos quando as instruções não estão claras","Costumo separar o que foi comprovado do que é suposição","Gosto de organizar as informações em uma ordem lógica","Quando uma decisão é importante, levanto dados antes","Costumo questionar pontos que parecem bons demais para ser verdade","Prefiro acompanhar de perto a execução para evitar falhas","Gosto de estudar o assunto antes de opinar","Costumo medir o resultado com indicadores objetivos"],
    b: ["e só depois tomo uma decisão.","mesmo que isso leve mais tempo do que o esperado.","pois precisão evita retrabalho.","e registro as conclusões para referência futura.","porque erros pequenos costumam crescer.","sem aceitar atalhos que comprometam a qualidade.","e reviso o raciocínio com calma.","pois confiança vem de dados consistentes.","mesmo que alguém prefira uma resposta mais rápida.","e explico o caminho que percorri.","porque um detalhe pode mudar tudo.","e ajusto minha posição se a evidência mudar.","para garantir que o padrão seja cumprido.","sem pressa para concluir.","e só então compartilho o resultado."],
  },
};
const TR: Trait[] = ["D", "I", "S", "C"];

// ---------- gerador determinístico: id (0..9999) + salt de sessão ----------
export function generateQuestion(id: number, salt: number, mode: Mode = "most"): Question {
  const r = mulberry32(id * 7919 + salt);
  const text = `${CTX[id % 25]} ${TRG[Math.floor(id / 25) % 20]}`;
  const ask = mode === "least" ? pick(r, ASK_LEAST) : (ASK[Math.floor(id / 500) % 20] as string);
  const options: Option[] = shuffle(r, TR).map((t) => ({
    trait: t,
    text: `${pick(r, POOL[t].a)} ${pick(r, POOL[t].b)}`,
  }));
  return { id, text, ask, mode, options: shuffle(r, options) };
}

// ---------- pontuação ----------
// "most": +1 no perfil escolhido. "least": +1/3 nos outros três perfis.
function score(ans: Answer[]): Scores {
  const s: Scores = { D: 0, I: 0, S: 0, C: 0 };
  ans.forEach(({ t, m }) => {
    if (m === "least") TR.filter((x) => x !== t).forEach((x) => (s[x] += 1 / 3));
    else s[t] += 1;
  });
  TR.forEach((k) => (s[k] = Math.round((s[k] / ans.length) * 100)));
  return s;
}

const PROFILES: Record<Trait, { name: string; color: string; strong: string[]; weak: string[] }> = {
  D: { name: "Executora", color: "#dc2626", strong: ["Decisão rápida","Foco em resultado","Coragem para assumir riscos"], weak: ["Impaciência","Pouca escuta em momentos de pressão","Pode soar dura ou autoritária"] },
  I: { name: "Comunicadora", color: "#eab308", strong: ["Carisma e persuasão","Criatividade","Energia que motiva pessoas"], weak: ["Dispersão e falta de foco","Dificuldade com detalhes","Pode prometer mais do que entrega"] },
  S: { name: "Planejadora", color: "#16a34a", strong: ["Constância e lealdade","Escuta e empatia","Organização do processo"], weak: ["Resistência a mudanças","Dificuldade em dizer não","Evita confrontos necessários"] },
  C: { name: "Analista", color: "#2563eb", strong: ["Precisão e qualidade","Pensamento crítico","Análise profunda de dados"], weak: ["Perfeccionismo","Demora para decidir","Pode ser visto como frio ou crítico demais"] },
};
const COLOR_NAME: Record<Trait, string> = { D: "Vermelho", I: "Amarelo", S: "Verde", C: "Azul" };

// ---------- componente ----------
export default function TesteDisc() {
  const [stage, setStage] = useState<Stage>("intro");
  const [qs, setQs] = useState<{ t1: Question[]; t2: Question[] }>({ t1: [], t2: [] });
  const [i, setI] = useState(0);
  const [a1, setA1] = useState<Answer[]>([]);
  const [a2, setA2] = useState<Answer[]>([]);
  const [sel, setSel] = useState<number | null>(null);

  const start = () => {
    const salt = Math.floor(Math.random() * 1e9);
    // 30 ids distintos entre os 10.000 -> nenhum repete entre teste 1 e 2
    const ids = shuffle(Math.random, Array.from({ length: TOTAL_QUESTIONS }, (_, k) => k)).slice(0, 30);
    setQs({
      t1: ids.slice(0, 15).map((id) => generateQuestion(id, salt)),
      t2: ids.slice(15).map((id, k) => generateQuestion(id, salt, k % 3 === 2 ? "least" : "most")),
    });
    setA1([]);
    setA2([]);
    setI(0);
    setSel(null);
    setStage("t1");
  };

  const next = () => {
    const list = stage === "t1" ? qs.t1 : qs.t2;
    const atual = list[i];
    if (!atual || sel === null) return;
    const entry: Answer = { t: atual.options[sel]?.trait ?? "D", m: atual.mode };
    setSel(null);
    if (stage === "t1") {
      setA1([...a1, entry]);
      if (i === 14) {
        setI(0);
        setStage("t2");
      } else setI(i + 1);
    } else {
      setA2([...a2, entry]);
      if (i === 14) setStage("result");
      else setI(i + 1);
    }
  };

  if (stage === "intro") {
    return (
      <Wrap>
        <div className="centro">
        <h1>Teste de Perfil Comportamental</h1>
        <p>São 30 perguntas em duas etapas de 15. Responda com sinceridade: escolha o que você <b>realmente faz</b>, não o que seria ideal. Não existem respostas certas ou erradas.</p>
        <button className="btn-amarelo" onClick={start}>Começar</button>
        </div>
      </Wrap>
    );
  }

  if (stage === "result") {
    const p1 = score(a1);
    const p2 = score(a2);
    const avg = Object.fromEntries(TR.map((k) => [k, Math.round((p1[k] + p2[k]) / 2)])) as Scores;
    const rank = [...TR].sort((x, y) => avg[y] - avg[x]);
    const top = (p: Scores) => [...TR].sort((x, y) => p[y] - p[x])[0] as Trait;
    const fidelity = TR.reduce((s, k) => s + Math.min(p1[k], p2[k]), 0); // sobreposição 0-100
    const same = top(p1) === top(p2);
    const level = fidelity >= 75 ? "Alta" : fidelity >= 55 ? "Moderada" : "Baixa";
    const pri = rank[0] as Trait;
    const sec = rank[1] as Trait;
    return (
      <Wrap>
        <h1>Seu resultado</h1>
        <p className="aviso">
          <b>Esta é uma estimativa comportamental</b>, baseada nas suas respostas a este teste. Não é um laudo psicológico
          e não substitui uma avaliação profissional.
        </p>
        <p className="muted">Fidelidade entre os testes: <b>{fidelity}% ({level})</b> · Perfil principal {same ? "confirmado" : "divergiu"} no teste 2.</p>
        {rank.map((k) => (
          <div key={k} className="bar">
            <span>{PROFILES[k].name} ({COLOR_NAME[k]})</span>
            <div><i style={{ width: avg[k] + "%", background: PROFILES[k].color }} /></div>
            <b>{avg[k]}%</b>
          </div>
        ))}
        <div className="card" style={{ borderColor: PROFILES[pri].color }}>
          <h3>Primário: {PROFILES[pri].name} — {avg[pri]}%</h3>
          <p><b>Pontos fortes:</b> {PROFILES[pri].strong.join(" · ")}</p>
          <p><b>Pontos de atenção:</b> {PROFILES[pri].weak.join(" · ")}</p>
        </div>
        <div className="card" style={{ borderColor: PROFILES[sec].color }}>
          <h3>Secundário: {PROFILES[sec].name} — {avg[sec]}%</h3>
          <p><b>Pontos fortes:</b> {PROFILES[sec].strong.join(" · ")}</p>
          <p><b>Pontos de atenção:</b> {PROFILES[sec].weak.join(" · ")}</p>
        </div>
        <p className="aviso">
          Lembrete: esta estimativa é apenas um ponto de partida para conversas e não deve ser usada como única base para decisões.
        </p>
        <button className="btn" onClick={start}>Refazer (novas perguntas)</button>
      </Wrap>
    );
  }

  const q = (stage === "t1" ? qs.t1 : qs.t2)[i];
  if (!q) return null;
  const pct = ((i + (stage === "t2" ? 15 : 0)) / 30) * 100;
  return (
    <Wrap>
      <div className="muted">Etapa {stage === "t1" ? 1 : 2} de 2 · Pergunta {i + 1}/15</div>
      <div className="prog"><i style={{ width: pct + "%" }} /></div>
      <h2>{q.text}</h2>
      <p><b>{q.ask}</b></p>
      <div className="opcoes">
      {q.options.map((o, k) => (
        <button key={k} className={"opt" + (sel === k ? " on" : "")} onClick={() => setSel(k)}>
          <span className="lt">{"ABCD"[k]}</span>
          <span className="tx">{o.text}</span>
        </button>
      ))}
      </div>
      <button className="btn" disabled={sel === null} onClick={next}>{stage === "t2" && i === 14 ? "Ver resultado" : "Próxima"}</button>
    </Wrap>
  );
}

function Wrap({ children }: { children: ReactNode }) {
  return (
    <div className="disc">
      <style>{`
.disc{max-width:none;margin:0 auto;padding:28px 32px;font-family:system-ui,sans-serif;color:#1f2937}
.disc .opcoes{display:grid;gap:0}
@media (min-width:900px){.disc .opcoes{grid-template-columns:1fr 1fr;column-gap:14px}}
.disc h1{font-size:34px}.disc h2{font-size:28px;line-height:1.35}
.disc .muted{color:#6b7280;font-size:17px}
.disc .aviso{background:#fef9c3;border:1px solid #facc15;border-radius:10px;padding:12px 16px;font-size:17px;line-height:1.5}
.disc .prog{height:6px;background:#e5e7eb;border-radius:9px;margin:10px 0 20px}
.disc .prog i{display:block;height:100%;background:#4f46e5;border-radius:9px;transition:width .3s}
.disc .opt{display:flex;gap:14px;width:100%;text-align:left;padding:20px 22px;margin:10px 0;border:2px solid #e5e7eb;border-radius:14px;background:#fff;color:inherit;cursor:pointer;font-size:20px;line-height:1.45}
.disc .opt.on{border-color:#4f46e5;background:#eef2ff}
.disc .lt{font-weight:700;color:#4f46e5;font-size:22px}
.disc .tx{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.disc .btn{margin-top:18px;padding:14px 28px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font-size:19px;cursor:pointer}
.disc .btn:disabled{opacity:.4;cursor:not-allowed}
.disc .centro{text-align:center;padding:16px 0}
.disc .btn-amarelo{margin-top:20px;padding:14px 40px;border:0;border-radius:10px;background:#facc15;color:#1f2937;font-size:19px;font-weight:700;cursor:pointer}
.disc .btn-amarelo:hover{background:#eab308}
.disc .btn-amarelo{animation:discPulso 2.2s ease-in-out infinite}
@keyframes discPulso{0%,100%{box-shadow:0 0 0 0 rgba(250,204,21,.45)}50%{box-shadow:0 0 0 9px rgba(250,204,21,0)}}
@media (prefers-reduced-motion:reduce){.disc .btn-amarelo{animation:none}}
.disc .bar{display:grid;grid-template-columns:220px 1fr 60px;gap:12px;align-items:center;margin:10px 0;font-size:18px}
.disc .bar div{height:12px;background:#e5e7eb;border-radius:9px;overflow:hidden}
.disc .bar i{display:block;height:100%}
.disc .card{border-left:6px solid;background:#f9fafb;padding:12px 16px;border-radius:10px;margin:14px 0}
`}</style>
      {children}
    </div>
  );
}
