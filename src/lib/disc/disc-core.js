/* disc-core.js — núcleo de cálculo do Diagnóstico DISC da Orcoma
 *
 * Gerado a partir do painel em produção (diagnostico-disc.html) em 2026-12-09.
 * O código foi COPIADO, não reescrito: o comportamento é idêntico ao do sistema
 * que gerou os relatórios já existentes.
 *
 * Sem DOM, sem framework. Roda em Node e no navegador.
 *
 * Uso:
 *   const core = require("./disc-core.js");
 *   const X = core.computeReport(doc);   // doc = respostas brutas
 *   const d = core.decodeCode(codigo);   // código v1, v2 ou v3 do formulário
 *
 * Formato de doc esperado por computeReport:
 *   { nome, empresa, cargo, setor, attempts, finishedAt,
 *     p1: { sel: ["Calmo","Organizado",...], ms, firstMs, unmarks },
 *     p2: { sel: [...], ms, firstMs, unmarks },
 *     t2: [ { row: 0, seq: ["S","C","I","D"], ms }, ... 10 linhas ],
 *     focus: { blurs, awayMs }, totalMs, talentos, areaDesejada }
 *
 * Adaptação: a única mudança em relação ao original é a última linha (export ESM),
 * necessária para o Vite. Todo o resto é idêntico.
 *
 * NÃO altere as palavras, as fórmulas nem os pesos: os resultados deixam de
 * ser comparáveis com as avaliações já aplicadas.
 */
"use strict";

const fmt = ms=>{const s=Math.round((ms||0)/1000);const m=Math.floor(s/60);return m?`${m}min ${String(s%60).padStart(2,"0")}s`:`${s}s`;};

const K = ["D","I","S","C"];

const WORDS = {
  D:{n:["Determinado","Competitivo","Ousado","Direto","Decidido","Independente","Exigente","Persistente","Audacioso","Objetivo"], t:["Impaciente","Autoritário","Irritado"]},
  I:{n:["Comunicativo","Entusiasmado","Sociável","Otimista","Persuasivo","Inspirador","Espontâneo","Expressivo","Estimulado","Carismático"], t:["Impulsivo","Disperso","Agitado"]},
  S:{n:["Calmo","Paciente","Pacífico","Estável","Leal","Prestativo","Ponderado","Bom ouvinte","Constante","Cooperativo"], t:["Acomodado","Resistente a mudanças","Indeciso"]},
  C:{n:["Organizado","Detalhista","Analítico","Preciso","Cauteloso","Disciplinado","Criterioso","Metódico","Reservado","Perfeccionista"], t:["Crítico","Inflexível","Nervoso"]}
};
// palavras de controle (virtudes improváveis) — só na etapa 1

const CONTROL = ["Infalível","Nunca se irrita","Sem defeitos","Agrada a todos","Sempre de bom humor"];
// pares contraditórios

const CONTRA = [["Calmo","Nervoso"],["Paciente","Impaciente"],["Pacífico","Irritado"],["Organizado","Disperso"],["Estável","Agitado"],["Decidido","Indeciso"],["Ponderado","Impulsivo"]];

const BASE = [];
for (const f of "DISC"){ WORDS[f].n.forEach(w=>BASE.push({w,f,t:false})); WORDS[f].t.forEach(w=>BASE.push({w,f,t:true})); }

const PER_FACTOR = 13;

const FACT = {}; BASE.forEach(a=>FACT[a.w]=a);

// escolha forçada: 12 blocos, uma palavra de cada fator, todas positivas

const FC = [
 {D:"Assertivo",I:"Animado",S:"Tranquilo",C:"Cuidadoso"},
 {D:"Corajoso",I:"Falante",S:"Gentil",C:"Exato"},
 {D:"Líder nato",I:"Popular",S:"Amável",C:"Correto"},
 {D:"Dinâmico",I:"Divertido",S:"Sereno",C:"Sistemático"},
 {D:"Firme",I:"Convincente",S:"Compreensivo",C:"Minucioso"},
 {D:"Arrojado",I:"Alegre",S:"Tolerante",C:"Rigoroso"},
 {D:"Focado em metas",I:"Motivador",S:"Confiável",C:"Planejado"},
 {D:"Autoconfiante",I:"Extrovertido",S:"Conciliador",C:"Lógico"},
 {D:"Desafiador",I:"Envolvente",S:"Moderado",C:"Prudente"},
 {D:"Resoluto",I:"Empolgado",S:"Harmonioso",C:"Racional"},
 {D:"Pioneiro",I:"Cativante",S:"Consistente",C:"Técnico"},
 {D:"Ambicioso",I:"Animador",S:"Dedicado",C:"Ordenado"}
];

const REPEAT = [2,7]; // blocos de controle: mesma ideia com outras palavras

const ALT = {
 2:{D:"Destemido",I:"Simpático",S:"Afetuoso",C:"Zeloso"},
 7:{D:"Seguro de si",I:"Expansivo",S:"Apaziguador",C:"Investigativo"}
};

const T2 = [
 {C:"Autodisciplinado / Atento a detalhes / Diligente",D:"Autoconfiante / Independente / Dominante",S:"Acolhedor / Amigável / Paciente",I:"Comunicativo / Alegre / Extrovertido"},
 {C:"Criterioso / Cuidadoso / Especialista",D:"Proativo / Empreendedor / Corajoso",S:"Agradável / Tranquilo / Organizado",I:"Participativo / Relacionável / Flexível"},
 {C:"Idealizador / Perfeccionista / Uniforme",D:"Prático / Rápido / Eficiente",S:"Calmo / Rotineiro / Constante",I:"Persuasivo / Contagiante / Estimulador"},
 {C:"Conforme / Sistemático / Sensato",D:"Objetivo / Assertivo / Focado em resultados",S:"Conciliador / Conselheiro / Bom ouvinte",I:"Preza pelo prazer / Emotivo / Divertido"},
 {C:"Preciso / Lógico / Racional",D:"Determinado / Firme / Enérgico",S:"Comedido / Amável / Mediador",I:"Criativo / Falante / Distraído"},
 {C:"Profundo / Perceptivo / Estratégico",D:"Lutador / Combativo / Agressivo",S:"Autocontrolado / Conservador / Responsável",I:"Participativo / Facilitador / Influenciador"},
 {C:"Exato / Exigente / Estruturado",D:"Automotivado / Pioneiro / Impulsionador",S:"Persistente / Prevenido / Tolerante",I:"Articulador / Empolgante / Motivado"},
 {C:"Ponderado / Ordenador / Analisador",D:"Resolvedor / Destemido / Desafiador",S:"Aconselhador / Harmônico / Apoiador",I:"Vaidoso / Simpático / Gosta de ser reconhecido"},
 {C:"Conservador / Aprofunda conhecimentos",D:"Competitivo / Assume riscos / Desbravador",S:"Moderado / Equilibrado / Estável",I:"Entusiasmado / Impulsivo / Otimista"},
 {C:"Regulador / Especialista / Orientador",D:"Direcionador / Solucionador / Empreendedor",S:"Conciliador / Observador / Diplomata",I:"Agregador / Sociabilidade / Mobilidade"}
];

const HEX = {D:"#C4524A",I:"#D39A1F",S:"#3A8F6E",C:"#3A70B8"};

const F = {
 D:{nome:"Dominância",perfil:"Executor",
  lideranca:"Lidera pela direção e pelo exemplo: define metas claras, cobra resultados e decide rápido, mesmo com informação incompleta. Assume o comando naturalmente em situações de crise.",
  comunicacao:"Direta, objetiva e breve. Vai ao ponto, prefere fatos e conclusões a explicações longas. Pode soar ríspida quando está com pressa.",
  execucao:"Ritmo acelerado e foco em resultado e prazo. Gosta de desafios e de resolver problemas; tende a delegar detalhes e tarefas repetitivas.",
  pressao:"Fica mais controlador e impaciente. Pode atropelar pessoas e processos para garantir o resultado.",
  responsabilidade:"Assume o resultado final e as decisões difíceis. Espera autonomia na mesma medida em que é cobrado.",
  motivadores:"Desafios, autonomia, metas ambiciosas e reconhecimento por resultados.",
  fortes:"Decisão, senso de urgência, coragem para mudar, foco em resultado.",
  atencao:"Impaciência, pouca escuta, tendência a ignorar detalhes e o clima da equipe.",
  gestao:"Dê metas claras e autonomia para chegar nelas. Seja objetivo nas conversas e combine limites sobre como tratar a equipe.",
  mod:{lideranca:"ganha firmeza para cobrar e decidir",comunicacao:"fica mais direta e assertiva",execucao:"ganha senso de urgência e foco em entrega",pressao:"tende a reagir de forma mais dura e impaciente",responsabilidade:"chama para si decisões e riscos"},
  up:"ser mais firme, rápido e decidido", down:"moderar a assertividade e o ritmo"},
 I:{nome:"Influência",perfil:"Comunicador",
  lideranca:"Lidera pelo entusiasmo e pela inspiração. Engaja pessoas, cria clima positivo e vende a ideia antes de cobrar a execução.",
  comunicacao:"Expressiva, calorosa e persuasiva. Fala com facilidade, usa histórias e exemplos e se adapta ao público. Pode se alongar ou prometer além do que consegue cumprir.",
  execucao:"Rápido para começar e criativo para encontrar caminhos, mas perde energia em tarefas longas, repetitivas ou solitárias. Rende mais em interação.",
  pressao:"Fala mais, dispersa, busca apoio nas pessoas e pode se desorganizar ou evitar o conflito com humor.",
  responsabilidade:"Assume compromissos com entusiasmo; precisa de acompanhamento e de prazos visíveis para sustentar a entrega.",
  motivadores:"Reconhecimento público, convivência, variedade e liberdade para se expressar.",
  fortes:"Networking, persuasão, otimismo, criatividade, energia para mobilizar o grupo.",
  atencao:"Dispersão, desorganização, dificuldade com rotina e com detalhes.",
  gestao:"Reconheça em público, dê variedade e contato com pessoas. Combine prazos por escrito e faça acompanhamentos curtos e frequentes.",
  mod:{lideranca:"ganha capacidade de engajar e inspirar a equipe",comunicacao:"fica mais calorosa, persuasiva e expressiva",execucao:"ganha energia e criatividade para começar coisas novas",pressao:"tende a falar mais, dispersar ou buscar apoio nas pessoas",responsabilidade:"busca envolver os outros e dividir a responsabilidade"},
  up:"se expor mais, comunicar e interagir mais", down:"ser mais contido, reservado e focado"},
 S:{nome:"Estabilidade",perfil:"Planejador",
  lideranca:"Lidera pelo apoio e pela consistência. Cuida do time, mantém a harmonia, escuta antes de decidir e constrói confiança ao longo do tempo.",
  comunicacao:"Calma, gentil e acolhedora. Escuta mais do que fala e evita confrontos. Pode deixar de dizer o que pensa para não gerar desconforto.",
  execucao:"Ritmo constante e previsível. Excelente em rotinas, processos contínuos e trabalho em equipe; precisa de tempo para se adaptar a mudanças bruscas.",
  pressao:"Retrai-se, cede para evitar conflito e guarda o desconforto. Pode resistir de forma silenciosa a mudanças impostas.",
  responsabilidade:"Muito leal aos compromissos e às pessoas. Cumpre o combinado com regularidade e raramente abandona uma tarefa.",
  motivadores:"Segurança, ambiente harmonioso, clareza do que é esperado e reconhecimento sincero.",
  fortes:"Paciência, lealdade, cooperação, constância e escuta.",
  atencao:"Resistência a mudanças, dificuldade de dizer não, lentidão para decidir.",
  gestao:"Antecipe mudanças e explique o porquê. Dê tempo de adaptação e crie espaço seguro para a pessoa discordar.",
  mod:{lideranca:"ganha escuta, paciência e cuidado com o time",comunicacao:"fica mais calma, acolhedora e diplomática",execucao:"ganha constância e ritmo sustentável na rotina",pressao:"tende a se retrair, ceder e guardar o desconforto",responsabilidade:"cumpre compromissos de forma leal e contínua"},
  up:"ter mais paciência, constância e cooperação", down:"aceitar mais mudanças e um ritmo mais rápido"},
 C:{nome:"Conformidade",perfil:"Analista",
  lideranca:"Lidera pelo método e pela competência técnica. Define padrões, processos e critérios claros; decide com base em dados e evidências.",
  comunicacao:"Precisa, técnica e fundamentada. Prefere comunicação escrita e organizada, faz perguntas para entender a fundo. Pode parecer fria ou excessivamente crítica.",
  execucao:"Organizado, detalhista e cuidadoso com qualidade e regras. Entrega com poucos erros, mas pode demorar por buscar a perfeição.",
  pressao:"Fica mais crítico, rígido e ansioso com erros. Pode se isolar, travar na análise ou se apegar às regras.",
  responsabilidade:"Responde pela qualidade, pela conformidade e pela exatidão do que entrega. Não gosta de assumir riscos sem informação suficiente.",
  motivadores:"Clareza de regras, tempo para fazer bem feito, qualidade e reconhecimento da competência técnica.",
  fortes:"Precisão, organização, análise, disciplina e senso de qualidade.",
  atencao:"Perfeccionismo, lentidão para decidir, crítica excessiva, pouca flexibilidade.",
  gestao:"Passe instruções claras e por escrito, com critérios de qualidade. Defina o nível de detalhe esperado e um prazo para decidir.",
  mod:{lideranca:"ganha critério, planejamento e padrão de qualidade",comunicacao:"fica mais técnica, fundamentada e cuidadosa com as palavras",execucao:"ganha precisão, organização e atenção às regras",pressao:"tende a ficar mais crítico, rígido ou ansioso com erros",responsabilidade:"responde pela qualidade e conformidade do que entrega"},
  up:"ser mais detalhista, organizado e seguir regras", down:"flexibilizar padrões e decidir com menos informação"}
};

const COMBO = {DI:"Executor comunicador",DS:"Executor persistente",DC:"Executor estrategista",ID:"Comunicador realizador",IS:"Comunicador relacional",IC:"Comunicador criterioso",SD:"Planejador realizador",SI:"Planejador conciliador",SC:"Planejador especialista",CD:"Analista decisivo",CI:"Analista consultivo",CS:"Analista meticuloso"};

const DIMS = [["lideranca","Liderança"],["comunicacao","Comunicação"],["execucao","Execução"],["pressao","Sob pressão"],["responsabilidade","Responsabilidade"]];

const DEV = {
 D:{up:{titulo:"Desenvolver assertividade e tomada de decisão",
   comp:["Posicionar-se em reuniões com uma opinião clara","Decidir dentro de um prazo combinado, sem esperar certeza total","Cobrar prazos de forma direta e respeitosa"],
   m30:"Escolher uma decisão pequena por semana e tomá-la sozinho, anotando o motivo.",
   m60:"Conduzir um alinhamento curto com pauta, responsáveis e prazos definidos no final.",
   m90:"Assumir uma meta ou indicador do setor e apresentar o resultado para a liderança.",
   lider:"Delegar decisões com autonomia real e não refazer o que foi decidido. Dar retorno sobre a postura logo após as situações.",
   ind:"Decisões tomadas no prazo e menos dúvidas levadas à liderança."},
  down:{titulo:"Moderar a intensidade e ampliar a escuta",
   comp:["Ouvir até o fim antes de responder","Explicar o porquê das cobranças","Pedir a opinião do time antes de decidir o que afeta todos"],
   m30:"Em cada reunião, fazer pelo menos uma pergunta antes de dar a própria opinião.",
   m60:"Trocar ordens por pedidos com contexto: “preciso disso até tal dia porque…”.",
   m90:"Pedir retorno sincero de dois colegas sobre como se sentem ao serem cobrados.",
   lider:"Sinalizar em particular, logo depois, quando o tom passar do ponto.",
   ind:"Menos atritos e equipe trazendo problemas mais cedo."}},
 I:{up:{titulo:"Desenvolver comunicação e relacionamento",
   comp:["Compartilhar andamento e ideias sem esperar ser perguntado","Aproximar-se de colegas de outros setores","Reconhecer o trabalho dos colegas"],
   m30:"Dar uma atualização curta por dia à equipe sobre o que está fazendo.",
   m60:"Apresentar um resultado ou uma melhoria em reunião.",
   m90:"Conduzir um treinamento curto ou apoiar a integração de um colega novo.",
   lider:"Abrir espaço para a pessoa falar nas reuniões e reconhecer as iniciativas em público.",
   ind:"Participação maior nas reuniões e colegas procurando a pessoa."},
  down:{titulo:"Aumentar o foco e reduzir a dispersão",
   comp:["Terminar uma tarefa antes de começar outra","Registrar os combinados por escrito","Ser mais breve e objetivo nas reuniões"],
   m30:"Definir três prioridades por dia e revisá-las no fim do expediente.",
   m60:"Criar blocos de trabalho sem interrupção, por exemplo dois de 50 minutos por dia.",
   m90:"Entregar um projeto completo cumprindo os prazos intermediários.",
   lider:"Fazer acompanhamentos curtos e frequentes e deixar os prazos visíveis.",
   ind:"Menos pendências abertas e prazos cumpridos."}},
 S:{up:{titulo:"Desenvolver constância, paciência e cooperação",
   comp:["Seguir a rotina até o fim antes de mudar de foco","Ouvir o colega com atenção antes de sugerir","Oferecer ajuda antes de ser pedida"],
   m30:"Usar um checklist diário da rotina do setor.",
   m60:"Acompanhar um colega em uma tarefa, apoiando sem assumir o controle.",
   m90:"Ser a referência de uma rotina, garantindo que ela rode igual todos os meses.",
   lider:"Valorizar a consistência, e não só as entregas rápidas.",
   ind:"Menos retrabalho por pressa e colegas relatando mais apoio."},
  down:{titulo:"Ganhar iniciativa e flexibilidade diante de mudanças",
   comp:["Dizer quando discorda, com respeito","Propor melhorias em vez de esperar","Aceitar começar sem ter tudo definido"],
   m30:"Levar uma sugestão por semana para a reunião da equipe.",
   m60:"Participar da implantação de uma mudança no setor desde o início.",
   m90:"Liderar uma pequena mudança de processo.",
   lider:"Antecipar as mudanças explicando o porquê e perguntar diretamente a opinião da pessoa.",
   ind:"Mais posicionamento e adaptação mais rápida às mudanças."}},
 C:{up:{titulo:"Desenvolver organização, precisão e método",
   comp:["Conferir o trabalho antes de entregar","Seguir o procedimento padrão do processo","Documentar o que faz"],
   m30:"Usar um checklist de conferência nas entregas principais.",
   m60:"Organizar arquivos e controles no padrão do setor.",
   m90:"Revisar ou escrever o procedimento de uma atividade que executa.",
   lider:"Deixar claros os critérios de qualidade e dar retorno sobre erros com exemplos concretos.",
   ind:"Menos erros, retrabalho e não conformidades."},
  down:{titulo:"Flexibilizar padrões e decidir com mais agilidade",
   comp:["Definir quando o “bom o suficiente” basta","Decidir no prazo mesmo sem todos os dados","Dar retorno aos colegas com mais leveza"],
   m30:"Antes de cada tarefa, definir o nível de detalhe que ela realmente exige.",
   m60:"Estabelecer um prazo máximo de análise antes de decidir.",
   m90:"Entregar uma versão inicial para validação antes de finalizar.",
   lider:"Combinar o nível de detalhe esperado e reconhecer a agilidade.",
   ind:"Prazos mais curtos sem aumento de erros."}}
};

const BRIDGE = {
 DI:"Use a sua orientação para resultado: comunicar e engajar pessoas faz as entregas acontecerem mais rápido. Trate o relacionamento como parte da meta.",
 DS:"Veja a constância como estratégia: processos que rodam sem você liberam tempo para os desafios maiores.",
 DC:"Use o seu senso de exigência: qualidade também é resultado, e erro é retrabalho que atrasa a meta.",
 ID:"Use a sua facilidade de falar para se posicionar: decidir e cobrar pode ser feito com leveza e bom humor.",
 IS:"Use o seu gosto por pessoas: ouvir e apoiar os colegas é outra forma de se relacionar.",
 IC:"Use a sua criatividade para se organizar: crie seus próprios checklists e rotinas, do seu jeito.",
 SD:"Use a sua lealdade ao time: posicionar-se e decidir é uma forma de proteger as pessoas e os combinados.",
 SI:"Use a sua capacidade de escuta: comece se comunicando com quem já tem confiança e amplie aos poucos.",
 SC:"Use a sua constância: método e organização são rotinas, e rotina você já faz bem.",
 CD:"Use a sua análise: defina critérios antes e decida quando eles forem atendidos, sem esperar a certeza total.",
 CI:"Use o seu conhecimento técnico: compartilhar o que você sabe é a sua forma natural de se comunicar e ganhar espaço.",
 CS:"Use o seu gosto por método: paciência e cooperação também podem ser planejadas como parte do processo."
};

const PESSOA = {
 D:{comunicar:"Vá direto ao ponto. Comece pela conclusão e só depois explique, se ela pedir. Conversa longa sem decisão a irrita.",
    prazo:"Combine o resultado e a data, e deixe o caminho com ela. Microgerenciar trava mais do que ajuda.",
    feedback:"Direto, com fato e impacto. Ela aguenta ouvir o problema sem rodeio, mas reage mal a crítica vaga.",
    motiva:"Desafio, autonomia e reconhecimento por resultado.",
    cuidado:"Tende a atropelar pessoas e detalhes quando está com pressa."},
 I:{comunicar:"Converse, não despache. Ela precisa falar para pensar. Reconheça em público o que deu certo.",
    prazo:"Prazo visível e acompanhamento curto e frequente. Combine por escrito, porque o combinado verbal se perde.",
    feedback:"Comece pelo que funcionou, seja específico no ajuste e feche com o próximo passo. Crítica seca a desmonta.",
    motiva:"Reconhecimento, convivência, variedade e espaço para se expressar.",
    cuidado:"Dispersa e promete além do que entrega. Precisa de prioridade clara."},
 S:{comunicar:"Dê contexto e tempo. Pergunte diretamente a opinião dela, porque ela não se impõe para falar.",
    prazo:"Antecipe. Mudança em cima da hora derruba a entrega dela mais do que a de qualquer outro perfil.",
    feedback:"Em particular, com calma e deixando claro que a relação está preservada. Ela leva crítica para o pessoal.",
    motiva:"Segurança, clima harmonioso, clareza do que se espera e reconhecimento sincero.",
    cuidado:"Concorda para evitar conflito e guarda o desconforto. O silêncio dela não é concordância."},
 C:{comunicar:"Por escrito, com critério e dados. Dê tempo para ela analisar antes de pedir resposta.",
    prazo:"Defina junto o nível de detalhe aceitável e um prazo para decidir, senão ela refina até o limite.",
    feedback:"Com exemplo concreto e critério objetivo. Crítica genérica ela rebate ou ignora.",
    motiva:"Qualidade, regras claras, tempo para fazer bem feito e reconhecimento da competência técnica.",
    cuidado:"Perfeccionismo e lentidão para decidir. Trava quando falta informação."}
};

const ATRITO = {
 D:{D:"Dois perfis de comando. O risco é a disputa: as conversas viram queda de braço. Defina com clareza quem decide o quê e evite revisar decisão já tomada por ela.",
    I:"Você cobra resultado, ela precisa de conexão antes. Reserve dois minutos de conversa antes de entrar na cobrança: o rendimento muda.",
    S:"Seu ritmo a atropela. O que para você é objetividade, para ela é pressão. Avise as mudanças com antecedência e confirme se ela concordou de verdade.",
    C:"Você quer agora, ela quer certo. Combine antes o que é 'bom o suficiente' para cada entrega, senão vocês vão discutir prazo toda semana."},
 I:{D:"Ela é mais seca e objetiva que você. Não leve para o pessoal: corte o preâmbulo e vá ao ponto que a conversa flui.",
    I:"Clima ótimo e pouca cobrança. O risco aqui é combinar muito e registrar pouco. Feche sempre com prazo escrito.",
    S:"Você acelera e ela precisa de constância. Cuidado com a mudança frequente de prioridade, que a desorganiza mais do que parece.",
    C:"Seu entusiasmo não convence quem decide por dado. Leve números e critério, não só a ideia."},
 S:{D:"Ela é mais rápida e direta que você. Não interprete a pressa como desrespeito, e não evite a conversa difícil: ela prefere o confronto ao silêncio.",
    I:"Vocês se dão bem, e esse é o risco: cobrança que não acontece. Combine marcos e cobre nas datas.",
    S:"Dupla harmônica e pouco propensa a mudar. O risco é acomodar a rotina e deixar problema sem ser nomeado.",
    C:"Ela é mais exigente e crítica que você. O que soa como rigidez costuma ser cuidado com qualidade; peça o critério por escrito."},
 C:{D:"Ela decide com menos informação do que você gostaria. Em vez de pedir mais análise, combine quais dados bastam para decidir.",
    I:"Ela se comunica mais do que registra. Peça o combinado por escrito, mas sem transformar isso em controle.",
    S:"Vocês sustentam bem a rotina juntos. O risco é o excesso de zelo travar o ritmo; defina o detalhe suficiente.",
    C:"Dois perfeccionistas. Entregas tendem a atrasar por refinamento. Alguém precisa dizer quando está pronto, e esse alguém é você."}
};

const PAR = {
 DD:"Risco de disputa por espaço. Separe bem as responsabilidades.",
 DI:"Dupla de energia e velocidade, fraca em detalhe. Precisa de alguém conferindo.",
 DS:"Ritmos muito diferentes. A pessoa S tende a ceder e acumular desconforto.",
 DC:"Combinação forte: velocidade com critério. Atrito provável sobre prazo.",
 II:"Muita conversa e pouco registro. Combinados somem.",
 IS:"Convivência fácil e agradável. Cobrança mútua quase não acontece.",
 IC:"Visões opostas de trabalho. Rende se a C cuidar do método e a I da relação.",
 SS:"Dupla estável e previsível. Resistente a mudança.",
 SC:"Excelente para rotina e qualidade. Lenta para reagir a imprevisto.",
 CC:"Rigor em dobro. Tendem a travar na análise."
};

const LIDER = {
 D:{forca:"Você dá direção. O time sabe para onde ir e não fica parado esperando decisão.",
    cego:"Você confunde velocidade com clareza. O que já ficou decidido na sua cabeça muitas vezes não foi dito em voz alta, e a equipe executa adivinhando.",
    comunicacao:["Diga a decisão e o porquê. A decisão você já dá; o porquê é o que falta, e é ele que faz a pessoa decidir sozinha na próxima vez.",
                 "Faça uma pergunta de verdade no começo da conversa e espere a resposta inteira, sem completar a frase do outro.",
                 "Separe urgência de importância na sua própria fala. Se tudo que você pede soa urgente, o time passa a priorizar pelo seu tom de voz."],
    eficiencia:["Delegue o resultado, não o passo a passo. Dizer como fazer consome o seu tempo e tira a responsabilidade de quem executa.",
                "Pare de reabrir decisão já delegada. Cada vez que você refaz o que delegou, ensina o time a não decidir.",
                "Segure prioridade nova no meio da semana. A sua agilidade vira retrabalho na ponta."],
    assertividade:"Você já é assertivo; o risco é passar do ponto sem perceber. Assertividade é dizer o que precisa com clareza, sem desqualificar. Um teste simples: a frase que você vai dizer continuaria aceitável se fosse dita na frente de todo mundo?",
    melhoria:["Ouvir até o fim, sem interromper nem concluir pela pessoa.","Explicar o motivo junto com a ordem.","Dizer em voz alta o que deu certo, não só o que faltou."]},
 I:{forca:"Você engaja. As pessoas compram a ideia e o clima do time costuma ser bom, o que sustenta entrega em momento difícil.",
    cego:"Você acha que combinou porque conversou. Combinado falado e não registrado vira uma versão diferente na cabeça de cada um.",
    comunicacao:["Termine toda conversa com quem faz o quê até quando, por escrito. Leva um minuto e evita metade dos ruídos.",
                 "Fale menos nas reuniões. Se você fala primeiro e mais, o time concorda com você em vez de pensar.",
                 "Separe elogio de correção. Quando vêm na mesma frase, a pessoa só escuta o elogio."],
    eficiencia:["Reduza o número de assuntos abertos ao mesmo tempo. Começar é fácil para você; terminar é o que falta.",
                "Troque conversas longas e esporádicas por acompanhamentos curtos e fixos.",
                "Delegue o detalhe a quem gosta de detalhe, em vez de empurrar com o corpo."],
    assertividade:"Você suaviza para evitar o desconforto, e o recado se perde no caminho. Diga o problema em uma frase, sem rodeio e sem piada, e só depois ofereça apoio.",
    melhoria:["Registrar o combinado, sempre.","Sustentar a cobrança mesmo quando a relação é boa.","Dizer não a frente nova enquanto a anterior não terminou."]},
 S:{forca:"Você dá segurança. As pessoas falam com você o que não falariam com outro líder, e isso é um ativo raro.",
    cego:"Você evita o conflito e o problema cresce. Harmonia adiada custa mais caro depois, e costuma estourar na pessoa errada.",
    comunicacao:["Diga o problema no dia em que ele acontece, não na próxima reunião.",
                 "Troque “talvez a gente pudesse” por “preciso que”. A sua gentileza está no tom, não na ambiguidade.",
                 "Dê o feedback difícil sem amortecer tanto que a pessoa saia achando que está tudo bem."],
    eficiencia:["Defina prioridade e assuma o custo de dizer o que fica para depois.",
                "Não absorva a tarefa do time para não sobrecarregar ninguém: isso transforma você no gargalo.",
                "Padronize o que já funciona em vez de redecidir caso a caso."],
    assertividade:"Assertividade não é dureza, é clareza. Você consegue ser firme no conteúdo e gentil na forma, e é exatamente essa combinação que o time precisa de você.",
    melhoria:["Nomear o problema em vez de contorná-lo.","Decidir mesmo sem consenso.","Cobrar prazo sem pedir desculpas por cobrar."]},
 C:{forca:"Você garante critério e qualidade. O time erra menos e sabe o que é aceitável.",
    cego:"Você supõe que o critério é óbvio. O que está claro na sua cabeça raramente foi escrito, e a equipe entrega errado achando que acertou.",
    comunicacao:["Escreva o critério antes de cobrar o resultado.",
                 "Comece pela conclusão e deixe a análise para quem pedir. Boa parte do time se perde no caminho até lá.",
                 "Elogie de forma explícita. Para você, ausência de crítica é aprovação; para o time, é sinal de que está ruim."],
    eficiencia:["Defina o nível de detalhe aceitável por tipo de entrega e pare aí.",
                "Coloque prazo na sua própria análise, não só na dos outros.",
                "Aceite a versão 80% quando o custo dos 20% restantes for maior que o ganho."],
    assertividade:"Você tende a apontar o erro e não a pedir a mudança. Assertividade é dizer o que você quer que aconteça, não só o que está errado.",
    melhoria:["Decidir com a informação que existe.","Reconhecer o que está bom, em voz alta.","Flexibilizar o padrão quando o contexto pede."]}
};

const VOCE_COM = {
 D:{D:"Defina de antemão quem decide o quê e não revise decisão que já é dela.",
    I:"Dê dois minutos de conversa antes da cobrança e reconheça em público o que ela fez.",
    S:"Avise mudanças com antecedência e pergunte diretamente se ela concorda: o silêncio dela não é um sim.",
    C:"Combine o nível de detalhe aceitável antes do prazo, senão vocês vão discutir prazo todo mês."},
 I:{D:"Vá direto ao ponto com ela e não leve a secura para o lado pessoal.",
    I:"Feche cada conversa com prazo escrito: vocês dois confiam demais no combinado verbal.",
    S:"Mantenha a prioridade estável. Mudar de assunto toda semana desorganiza ela muito mais do que a você.",
    C:"Leve dado e critério, não só entusiasmo. Ela decide por evidência."},
 S:{D:"Não evite a conversa difícil com ela: prefere o confronto direto ao não dito.",
    I:"Cobre nas datas. A boa relação de vocês faz a cobrança simplesmente não acontecer.",
    S:"Alguém precisa nomear o problema nesta dupla, e esse alguém é você.",
    C:"Peça o critério por escrito e use como base da cobrança, em vez de ler como rigidez."},
 C:{D:"Combine quais dados bastam para decidir e aceite que ela vai decidir com menos do que você gostaria.",
    I:"Peça o combinado por escrito sem transformar isso em controle sobre ela.",
    S:"Defina o detalhe suficiente, senão o zelo de vocês dois trava o ritmo do setor.",
    C:"Alguém precisa dizer quando está pronto. Nesta dupla, é você."}
};

const ELA_COM = {
 D:"Explicar o porquê antes de cobrar, e esperar a resposta inteira antes de concluir.",
 I:"Registrar o que combinou e terminar o que começou antes de abrir frente nova.",
 S:"Dizer o que pensa na hora, mesmo discordando, em vez de concordar e guardar.",
 C:"Entregar antes de estar perfeito e avisar cedo quando o padrão vai atrasar a entrega."
};

const PACTO = {
 D:{D:"Toda decisão que afeta os dois passa por uma conversa curta antes, não depois.",
    I:"Ela registra o combinado ao fim de cada conversa; você não muda a prioridade no meio da semana.",
    S:"Mudança de rota é avisada com antecedência; ela avisa no mesmo dia quando não concorda.",
    C:"Vocês definem juntos, por tipo de entrega, o que é “bom o suficiente”, e isso vale para os dois."},
 I:{D:"A conversa de cobrança começa pelo ponto; ela aceita cinco minutos de alinhamento antes de executar.",
    I:"Nenhuma conversa termina sem prazo e responsável escritos.",
    S:"A prioridade muda no máximo uma vez por semana, e sempre com aviso.",
    C:"Você traz o objetivo, ela traz o critério, e os dois ficam no mesmo documento."},
 S:{D:"Problema é falado no dia; ela espera a sua posição antes de agir por conta.",
    I:"Acompanhamento semanal curto e com data fixa, que nenhum dos dois cancela por estar tudo bem.",
    S:"Uma vez por mês vocês nomeiam em voz alta o que não está funcionando, mesmo sem crise.",
    C:"Ela escreve o critério, você confirma o prazo, e a entrega é avaliada só por isso."},
 C:{D:"Antes de decidir, vocês listam os dados mínimos; com eles na mão, decide-se na hora.",
    I:"Ela registra; você comenta por escrito uma vez, não a cada versão.",
    S:"Vocês definem o detalhe suficiente por tipo de tarefa e param de revisar além disso.",
    C:"Alguém declara “pronto” e a entrega sai, com a ressalva anotada."}
};

const SEC_LIDER = {
 D:"O apoio de Dominância te dá mais coragem para decidir e bancar o que decidiu do que a maioria dos líderes com o seu perfil.",
 I:"O apoio de Influência te dá trânsito com as pessoas: você consegue dizer coisas duras sem romper a relação, e isso é raro.",
 S:"O apoio de Estabilidade te dá paciência: você sustenta a rotina e o time sente segurança perto de você.",
 C:"O apoio de Conformidade te dá critério: você não decide no achismo e isso dá previsibilidade ao time."
};

const SEM_SEC = "O seu perfil é concentrado num fator só, sem um segundo que equilibre. Na prática, o seu jeito é muito reconhecível e muito previsível: funciona bem quando o contexto pede exatamente isso, e trava quando pede o oposto.";

const EQUILIBRADO = "Nenhum fator domina claramente o seu perfil. Você se adapta ao contexto, o que é uma vantagem real, mas o time pode ter dificuldade de prever a sua reação e, por isso, de se antecipar a você.";

const FALTA = {
 D:{nome:"Dominância", cego:"Decidir rápido e bancar a decisão sozinho não é o seu forte. Em momento de impasse o time espera uma posição sua que demora a vir.",
    comunicar:"Dê a sua posição antes de abrir para discussão quando o assunto for urgente. Nem toda decisão precisa de consenso.",
    eficiencia:"Defina prazo para decidir, não só para executar. Decisão adiada custa mais que decisão imperfeita.",
    melhoria:"Tomar posição mesmo sem a concordância de todos."},
 I:{nome:"Influência", cego:"Comunicar e se expor não vem naturalmente. Você faz muito mais do que o time percebe, e o que não é comunicado não existe para quem está de fora.",
    comunicar:"Conte o que está acontecendo mesmo quando ninguém perguntou. O time preenche o silêncio com a própria imaginação.",
    eficiencia:"Reserve tempo de conversa individual na agenda. Para você isso parece perda de tempo e é onde a maior parte dos problemas aparece cedo.",
    melhoria:"Comunicar o andamento e reconhecer em voz alta o que deu certo."},
 S:{nome:"Estabilidade", cego:"Paciência e constância não são o seu forte. Você muda de ritmo e de prioridade mais rápido do que o time consegue acompanhar.",
    comunicar:"Repita o combinado. O que você já disse uma vez ainda não foi absorvido pela equipe.",
    eficiencia:"Mantenha a prioridade estável por pelo menos uma semana. A troca constante custa mais do que o ganho de reagir rápido.",
    melhoria:"Sustentar a rotina e a prioridade sem mudar no meio do caminho."},
 C:{nome:"Conformidade", cego:"Método e conferência não vêm naturalmente. Você confia no andamento e descobre o erro tarde, quando já virou retrabalho.",
    comunicar:"Escreva o que combinou. O seu time não tem como adivinhar o critério que está na sua cabeça.",
    eficiencia:"Crie um ponto fixo de conferência antes da entrega sair. Um checklist resolve a maior parte dos retrabalhos.",
    melhoria:"Registrar o combinado e conferir antes de dar por encerrado."}
};

const TENSAO_ACAO = {
 "Impaciente":"cortar a pessoa antes de ela terminar a frase",
 "Autoritário":"resolver por imposição quando está com pressa",
 "Irritado":"deixar a irritação transparecer no tom de voz",
 "Impulsivo":"responder antes de pensar",
 "Disperso":"abrir uma frente nova antes de fechar a anterior",
 "Agitado":"transmitir urgência onde ela não existe",
 "Acomodado":"deixar correr o que já não funciona",
 "Resistente a mudanças":"resistir à mudança antes de entender o motivo dela",
 "Indeciso":"adiar a decisão esperando uma segurança que não vem",
 "Crítico":"apontar o erro antes de reconhecer o acerto",
 "Inflexível":"manter o padrão mesmo quando o contexto mudou",
 "Nervoso":"deixar a própria tensão contaminar a equipe"
};

const GAP = {
 D:{mais:(n,nome)=>`Você decide e cobra num ritmo bem mais acelerado que ${nome} (${n} pontos a mais em Dominância). O que para você é objetividade, para ela chega como pressão.`,
    menos:(n,nome)=>`${nome} é mais direta e decidida que você (${n} pontos a mais em Dominância). O que pode parecer atropelo costuma ser só pressa de resolver.`},
 I:{mais:(n,nome)=>`Você se comunica e se expõe muito mais que ${nome} (${n} pontos a mais em Influência). Ela não vai disputar espaço de fala: se você não perguntar diretamente, ela não fala.`,
    menos:(n,nome)=>`${nome} se comunica muito mais que você (${n} pontos a mais em Influência). Dê espaço para ela falar e não confunda a necessidade de conversar com dispersão.`},
 S:{mais:(n,nome)=>`Você é mais paciente e constante que ${nome} (${n} pontos a mais em Estabilidade). O ritmo dela pode soar afobado; é urgência, não descuido.`,
    menos:(n,nome)=>`${nome} precisa de muito mais previsibilidade que você (${n} pontos a mais em Estabilidade). Mudança em cima da hora derruba a entrega dela mais do que a de qualquer outra pessoa do time.`},
 C:{mais:(n,nome)=>`Você é bem mais criterioso que ${nome} (${n} pontos a mais em Conformidade). O que você lê como descuido, para ela é agilidade: combine o nível de detalhe antes, não depois.`,
    menos:(n,nome)=>`${nome} é mais detalhista e criteriosa que você (${n} pontos a mais em Conformidade). O que parece lentidão costuma ser zelo com o que você não está vendo.`}
};

const SEC_PESSOA = {
 D:"Como tem Dominância de apoio, aguenta franqueza e prefere que você vá direto ao ponto.",
 I:"Como tem Influência de apoio, precisa de conversa antes da cobrança e responde muito bem a reconhecimento.",
 S:"Como tem Estabilidade de apoio, precisa de aviso prévio e de sentir que a relação está preservada.",
 C:"Como tem Conformidade de apoio, quer saber o critério antes de começar e não gosta de improviso."
};

const FRACO_DIM = {
 D:{lideranca:"Como Dominância é o seu fator mais baixo, evita assumir o comando e tende a esperar que outra pessoa decida.",
    comunicacao:"Raramente impõe a própria posição numa discussão, mesmo quando tem razão.",
    execucao:"Pode travar quando a tarefa exige decidir sem ter todas as respostas.",
    pressao:"Sob pressão recua em vez de confrontar, e o desconforto fica.",
    responsabilidade:"Assume a entrega com facilidade, mas evita assumir a decisão difícil."},
 I:{lideranca:"Com Influência baixa, lidera pelo exemplo e não pelo discurso: o time percebe o que faz, não o que fala.",
    comunicacao:"Fala pouco do próprio trabalho. Costuma entregar mais do que aparece.",
    execucao:"Rende melhor sozinha ou em grupo pequeno do que em ambiente de muita interação.",
    pressao:"Fecha-se e resolve por conta, em vez de pedir ajuda.",
    responsabilidade:"Cumpre sem alarde, e por isso o esforço dela passa despercebido."},
 S:{lideranca:"Com Estabilidade baixa, muda de rumo com facilidade e pode deixar a equipe sem referência fixa.",
    comunicacao:"Vai direto ao assunto e pode soar brusca sem a intenção de ser.",
    execucao:"Cansa de rotina e processo repetitivo mais rápido que a média.",
    pressao:"Acelera e perde paciência com quem não acompanha o ritmo.",
    responsabilidade:"Compromete-se com várias frentes ao mesmo tempo e precisa de ajuda para priorizar."},
 C:{lideranca:"Com Conformidade baixa, decide pelo contexto e não pelo manual, o que agiliza e às vezes atropela o processo.",
    comunicacao:"Comunica a ideia geral e deixa o detalhe de fora, supondo que o outro preenche.",
    execucao:"Entrega rápido e pode deixar passar erro de conferência.",
    pressao:"Improvisa e pula etapa para dar conta do prazo.",
    responsabilidade:"Responde pelo resultado, mas resiste a documentar e padronizar o caminho."}
};

const INTENSIDADE_TXT = {
 "muito marcado":"Esse traço é muito forte no perfil dela: aparece em quase tudo que faz e é a primeira coisa que as pessoas percebem.",
 "marcado":"Esse traço é claro no perfil dela e aparece na maior parte das situações.",
 "moderado":"Esse traço predomina, mas sem dominar: ela consegue acessar os outros fatores quando a situação pede.",
 "equilibrado":"Nenhum fator domina o perfil dela. Adapta-se bastante ao contexto, o que é uma vantagem, mas torna o comportamento menos previsível para quem trabalha junto."
};

const MATURIDADE = {
 "1":{rotulo:"Não sabe ainda — precisa de direção", estilo:"Dirigir",
   oque:"Ela ainda não domina a tarefa. Autonomia agora não é confiança, é abandono.",
   como:"Mostre fazendo, não explicando. Divida em passos pequenos, defina o primeiro, acompanhe a entrega e só depois dê o próximo. Combine um ponto de contato por dia nas duas primeiras semanas.",
   erro:"Delegar inteiro e dizer “qualquer coisa me chama”. Ela não sabe o suficiente para saber o que perguntar.",
   prox:"Entregar a primeira tarefa inteira dentro do padrão, sem você refazer."},
 "2":{rotulo:"Está aprendendo — precisa de treino", estilo:"Treinar",
   oque:"Já executa, erra por falta de prática e de repertório. É a fase que mais consome tempo do líder e a que mais define o resultado futuro.",
   como:"Deixe ela tentar primeiro e corrija depois, com o erro na mão. Pergunte “como você faria?” antes de dar a resposta. Reduza o acompanhamento de diário para duas vezes por semana conforme acertar.",
   erro:"Perder a paciência e voltar a fazer por ela. Isso congela a pessoa no nível 2 por anos.",
   prox:"Executar o ciclo completo sem precisar de correção na entrega."},
 "3":{rotulo:"Sabe fazer — falta confiança ou constância", estilo:"Apoiar",
   oque:"A competência existe; o que falta é segurança, consistência ou motivação. O problema aqui raramente é técnico.",
   como:"Pare de ensinar e comece a perguntar. Devolva a decisão: “o que você acha que devemos fazer?”. Reconheça o acerto em voz alta, porque é disso que a confiança se alimenta. Acompanhe por resultado, não por tarefa.",
   erro:"Continuar instruindo quem já sabe. Soa como desconfiança e desmotiva exatamente quem estava quase pronto.",
   prox:"Decidir sozinha nos casos de rotina, sem te consultar."},
 "4":{rotulo:"Domina e entrega sozinha", estilo:"Delegar",
   oque:"Entrega sem você. O risco aqui não é erro, é tédio e perda.",
   como:"Dê um território inteiro, não tarefas. Combine só o resultado e a data de revisão. Use essa pessoa para formar as outras: ensinar é o próximo degrau dela.",
   erro:"Deixar quieta porque “está funcionando”. É assim que se perde o melhor da equipe para o concorrente.",
   prox:"Formar outra pessoa e assumir um território com resultado no nome dela."}
};

const MAT_NUANCE = {
 "1":{D:"Como é de perfil executor, vai querer pular etapa. Deixe claro que a autonomia vem rápido, mas vem depois da primeira entrega correta.",
      I:"Vai aprender conversando. Explique falando e peça que ela repita com as próprias palavras.",
      S:"Precisa de segurança antes de velocidade. Diga que errar nessa fase é esperado e não terá custo.",
      C:"Vai pedir o passo a passo escrito. Dê, porque com ele ela anda sozinha mais rápido que a média."},
 "2":{D:"Deixe ela errar em coisa pequena e cobre a correção. É assim que esse perfil aprende, não com aviso prévio.",
      I:"Combine registro escrito do que aprendeu, senão o aprendizado se perde entre uma conversa e outra.",
      S:"Repita o elogio quando acertar. Ela duvida de si mais do que o desempenho justifica.",
      C:"Defina o nível de acerto aceitável, senão ela trava buscando a perfeição antes de ter experiência."},
 "3":{D:"Dê um desafio maior agora. Esse perfil perde o interesse quando sente que já dominou.",
      I:"Reconheça na frente dos outros. Para ela, isso vale mais que qualquer outro incentivo.",
      S:"A constância dela já existe; o que falta é ela se autorizar a decidir. Pergunte e banque a resposta.",
      C:"Pare de revisar tudo. A revisão constante é lida por ela como desconfiança no próprio critério."},
 "4":{D:"Dê um projeto que seja dela do começo ao fim, ou ela vai procurar isso em outro lugar.",
      I:"Coloque para representar a equipe ou treinar os novos: é onde ela brilha e onde fica.",
      S:"Convide para padronizar o que faz bem. Ela constrói o processo que sustenta o setor.",
      C:"Peça que escreva o procedimento e forme quem está no nível 1. Ninguém faz isso melhor."}
};

const MAT_SEC = {
 D:"Com Dominância de apoio, ela tolera mal ser acompanhada de perto: explique que o acompanhamento é da fase, não da pessoa.",
 I:"Com Influência de apoio, ela precisa falar sobre o que está aprendendo; crie o espaço, senão ela desengata em silêncio.",
 S:"Com Estabilidade de apoio, ela avança mais devagar e mais firme: não confunda cautela com falta de capacidade.",
 C:"Com Conformidade de apoio, ela quer saber onde está o erro com precisão; feedback vago trava esse perfil."
};

const ENGAJA = {
 promotor:{rotulo:"Promotora — defende a empresa", curto:"promotora",
   p:{D:"Promotora e executora é a combinação que mais puxa resultado — e a que mais rápido se frustra se a empresa não acompanhar. Ela defende a casa e cobra a casa na mesma intensidade.",
      I:"É a sua melhor porta-voz. O que ela diz no corredor pesa mais que qualquer comunicado interno. Use isso de propósito, não por acaso.",
      S:"É a base do clima do setor. Promotora e estável, ela segura a equipe nos momentos ruins — e é exatamente por isso que costuma ser a última a receber atenção.",
      C:"Promotora e criteriosa, ela defende a empresa com argumento, não com entusiasmo. No dia em que ela parar de defender, haverá um motivo concreto e vale descobrir qual."},
   acao:{D:"Não confunda engajamento com resistência infinita. Pergunte o que ela quer em troca antes que ela precise pedir.",
      I:"Reconheça com conteúdo, não só com entusiasmo: ela já ouve muito elogio seu e o elogio fácil perdeu valor.",
      S:"Dê a ela um desafio novo. O seu cuidado tende a deixar os bons parados onde estão.",
      C:"Diga em voz alta que está satisfeito. Ela não vai deduzir isso do seu silêncio."}},
 neutro:{rotulo:"Neutra — nem defende nem critica", curto:"neutra",
   p:{D:"Neutra e executora quer dizer que ela entrega e não se envolve. Esse perfil vira promotor com desafio e vira detrator com micro-gestão.",
      I:"Neutra e comunicativa é sinal de alerta: esse perfil raramente é indiferente. Neutralidade aqui costuma ser decepção recente e ainda não dita.",
      S:"Neutra e estável é o estado mais comum e o mais fácil de ignorar. Ela não vai pedir nada. O que a move é reconhecimento constante, não evento.",
      C:"Neutra e criteriosa costuma ter uma razão específica e não dita: um processo que não funciona, uma promessa não cumprida. Pergunte diretamente; ela responde com precisão."},
   acao:{D:"Pergunte, não diagnostique. A sua tendência é concluir rápido o motivo e agir sobre a conclusão errada.",
      I:"Marque uma conversa de verdade, sem leveza: a sua simpatia faz ela dizer que está tudo bem só para encerrar o assunto.",
      S:"Nomeie o que você percebeu. Você nota esse tipo de mudança antes dos outros e costuma não falar.",
      C:"Trate como dado, não como falha de caráter dela: pergunte o que ela mudaria se dependesse dela."}},
 detrator:{rotulo:"Detratora — fala mal ou já desistiu", curto:"detratora",
   p:{D:"Detratora e executora é risco real: ela fala o que pensa, tem audiência e consegue mover o grupo. Trate o conteúdo da insatisfação, não o tom.",
      I:"Detratora e comunicativa é o cenário que mais contamina. Não é sobre calá-la: é sobre resolver a causa antes que a versão dela vire a versão do setor.",
      S:"Detratora e estável é a mais difícil de perceber: ela não reclama, ela se afasta. Costuma já estar com um pé fora quando o líder nota.",
      C:"Detratora e criteriosa vai listar os motivos com data e exemplo. Isso é um presente: é a auditoria gratuita da sua gestão, se você aguentar ouvir."},
   acao:{D:"Não enfrente. Ouça por inteiro antes de responder; com o seu perfil, essa conversa vira confronto em dois minutos.",
      I:"Não tente reconquistar pelo clima. Resolva o problema concreto que ela aponta, ou a simpatia vira cinismo.",
      S:"Não espere passar. Com o seu perfil, esse é o caso que mais demora a ser enfrentado e o que custa mais caro.",
      C:"Separe o que é fato do que é desabafo e responda ao fato — mas não descarte o desabafo só por ser impreciso."}}
};

const ENTREGA = {
 acima:{rotulo:"Entrega acima do esperado", curto:"acima do esperado"},
 dentro:{rotulo:"Entrega dentro do esperado", curto:"dentro do esperado"},
 abaixo:{rotulo:"Entrega abaixo do esperado", curto:"abaixo do esperado"}
};

const ENTREGA_MAT = {
 acima:{"1":"Entrega acima do esperado ainda sem dominar a função: é talento bruto. O movimento certo agora é acelerar o treino, não comemorar — gente assim aprende rápido e se frustra rápido.",
        "2":"Entrega acima do esperado enquanto ainda aprende. Encurte o ciclo de treino e comece a dar decisão: ela está pronta antes do calendário.",
        "3":"Entrega acima e já sabe fazer: o que falta é escopo, não capacidade. Se não aparecer um próximo passo visível, esse é o perfil que o mercado leva primeiro.",
        "4":"Entrega acima e domina a função. É a sua reserva estratégica: ou vira quem forma os outros, ou vira a próxima demissão voluntária do setor."},
 dentro:{"1":"Entrega dentro do esperado ainda em adaptação: é o caminho normal. Mantenha o acompanhamento curto e não conclua nada sobre ela ainda.",
        "2":"Entrega dentro do esperado enquanto aprende: está no ritmo. O risco é o líder parar de treinar achando que já resolveu.",
        "3":"Entrega dentro do esperado e já sabe fazer. Vale perguntar se é o limite dela ou o limite do que você pede: muita gente estaciona por falta de desafio, não de capacidade.",
        "4":"Domina a função e entrega o combinado, nada além. Normalmente é acomodação de um dos dois lados — e o lado do líder é o único que você controla."},
 abaixo:{"1":"Entrega abaixo do esperado e ainda não domina a função: provavelmente é falta de treino e de clareza, não falta de pessoa. Antes de cobrar, verifique o que foi efetivamente ensinado e por quem.",
        "2":"Entrega abaixo durante o aprendizado: olhe primeiro para a qualidade do treino e para o tempo que você reservou a ela. Cobrança sem treino nesse estágio só produz medo.",
        "3":"Entrega abaixo mesmo sabendo fazer: aqui o problema raramente é técnico. É motivação, contexto pessoal, relação com a liderança ou ausência de consequência. Investigue antes de treinar de novo.",
        "4":"Domina a função e entrega abaixo. Esse é o caso mais caro e o mais mal tratado: não é incapacidade, é escolha ou desligamento emocional. Precisa de conversa franca com prazo e consequência definidos."}
};

const SOMBRA = {
 D:"a mão pesada. Sob pressão, a sua objetividade vira impaciência, a cobrança vira tom e a decisão vira imposição. Você não percebe, porque do seu lado foi apenas eficiência.",
 I:"o encanto a serviço de você mesmo. Sob pressão você convence em vez de combinar, promete mais do que cabe e escapa da conversa chata trocando de assunto. A equipe sai animada e sem saber o que fazer.",
 S:"a passividade com cara de paciência. Sob pressão você aceita o inaceitável, engole o que deveria dizer e acumula. O que sai depois é frieza, afastamento ou uma reação desproporcional ao episódio.",
 C:"o julgamento silencioso. Sob pressão você se fecha, vira juiz do trabalho dos outros e passa a tratar erro como falha de caráter. A equipe sente que está sempre sendo avaliada e para de arriscar."
};

const SOMBRA_MIX = {
 D:{I:"Com Influência de apoio, a sua dureza vem embalada em carisma: você atropela e a sala ri junto. Quem foi atropelado não ri, e não vai te contar.",
    S:"Com Estabilidade de apoio, você alterna: segura por muito tempo e cobra tudo de uma vez. Para a equipe, parece que você virou outra pessoa do nada.",
    C:"Com Conformidade de apoio, a cobrança vem com a prova na mão. É difícil de contestar e, por isso mesmo, constrange mais do que você imagina."},
 I:{D:"Com Dominância de apoio, o seu carisma tem dente: contrariado, o mesmo humor vira ironia e cobrança em público.",
    S:"Com Estabilidade de apoio, você evita o conflito duas vezes: pela relação e pelo clima. O problema só chega até você quando já é tarde.",
    C:"Com Conformidade de apoio, você oscila entre empolgar e auditar. A equipe não sabe qual dos dois vai encontrar hoje, e se protege dos dois."},
 S:{D:"Com Dominância de apoio, você segura muito e depois decide sozinho, sem avisar. A equipe sente a virada como quebra do combinado.",
    I:"Com Influência de apoio, você transforma o desconforto em conversa agradável. Todo mundo sai bem da sala e nada muda.",
    C:"Com Conformidade de apoio, você registra a insatisfação em vez de falar dela. Quando a conversa enfim acontece, você tem uma lista e a pessoa tem um susto."},
 C:{D:"Com Dominância de apoio, o seu critério vira regra inegociável. Quem discorda não está debatendo: está errado.",
    I:"Com Influência de apoio, você critica com graça. A piada sobre o erro circula, e quem errou lembra dela por meses.",
    S:"Com Estabilidade de apoio, você não briga: você desiste da pessoa em silêncio. Ela continua ali, sem saber que já foi descartada."}
};

const SOMBRA_SEM = "Como o seu perfil é concentrado num fator só, esse lado aparece sempre do mesmo jeito. A vantagem é ser previsível; a desvantagem é que a equipe já aprendeu a se proteger dele, o que significa que te contam menos do que você imagina.";

const SOMBRA_EQ = "Como nenhum fator domina o seu perfil, o seu lado sombrio muda conforme o dia e a pressão. Para a equipe isso é mais difícil que um líder duro: ninguém consegue prever qual versão sua vai aparecer.";

const SOMBRA_FALTA = {
 D:"E como Dominância é o seu fator mais fraco, isso raramente aparece como grito: aparece como ausência. Você some da decisão e deixa a equipe sustentar um peso que era seu.",
 I:"E como Influência é o seu fator mais fraco, isso aparece mudo. Você se fecha, para de explicar, e a equipe preenche o silêncio com a pior hipótese.",
 S:"E como Estabilidade é o seu fator mais fraco, isso aparece como instabilidade: o seu humor e a sua prioridade mudam, e a equipe gasta energia tentando prever você.",
 C:"E como Conformidade é o seu fator mais fraco, isso aparece como régua móvel: o que foi aceito ontem é cobrado hoje, e a equipe não acerta porque o alvo se mexe."
};

const DESEST_ALTO = {
 D:"cobrar o resultado sem perguntar o que travou — a pessoa entende que o esforço dela não conta",
 I:"falar mais do que ouvir na conversa individual — quem tinha algo difícil a dizer desiste de dizer",
 S:"deixar a situação se arrastar para não confrontar — quem entrega bem percebe que não há consequência para quem não entrega",
 C:"apontar o detalhe errado antes do que deu certo — a pessoa passa a entregar o mínimo defensável, não o melhor que sabe"
};

const DESEST_BAIXO = {
 D:"não dar direção nem fechar a decisão — a pessoa trabalha sem saber se está no caminho certo e perde a confiança em você",
 I:"não reconhecer em voz alta — o seu silêncio é lido como insatisfação, mesmo quando você está satisfeito",
 S:"mudar a prioridade no meio do caminho — o que já estava feito vira perda, e ninguém se empenha no próximo",
 C:"cobrar um critério que nunca escreveu — a pessoa erra sem ter como acertar e conclui que é implicância"
};

const SOBRESSAI = {
 D:{reage:"Com o seu perfil, a reação típica não é bloquear: é competir. Você acelera, assume mais e tenta mostrar que ainda é o melhor. A equipe sente a disputa e para de entregar justamente o que brilha.",
    faz:"Entregue a ela um resultado com o nome dela, em público, e cobre de si mesmo a sua parte: formar quem te supera é a única entrega que um perfil executor não consegue fazer sozinho."},
 I:{reage:"Com o seu perfil, a reação típica é dividir o palco sem querer dividir: você elogia e, no meio do elogio, reconta a história com você no centro. Quem fez o trabalho percebe na hora.",
    faz:"Descreva o que ela fez com detalhe e termine a frase sem acrescentar a sua parte. Depois coloque-a para falar exatamente no lugar onde você normalmente falaria."},
 S:{reage:"Com o seu perfil, a reação típica é recuar: você se afasta em silêncio, evita o assunto e deixa de dar o trabalho difícil para ela, achando que protege o grupo. Ela lê isso como desinteresse por ela.",
    faz:"Diga em voz alta que ela é melhor que você naquilo. Vindo de um líder com o seu perfil, isso soa verdadeiro e não como falsa modéstia — e é o que a prende na equipe."},
 C:{reage:"Com o seu perfil, a reação típica é achar defeito: você encontra o ponto técnico frágil e dirige a atenção para ele. Tecnicamente você tem razão; na prática, está diminuindo a pessoa.",
    faz:"Antes de apontar o que faltou, diga o que o trabalho dela resolveu. Em seguida peça que ela escreva o método: transformar o talento dela em padrão do setor é ganho seu, não perda."}
};

const ASSERT_VOCE = {
 D:"No seu caso, as três primeiras partes saem rápido e a quarta não sai: você diz o fato, o impacto e o pedido, e já está fora da sala. Sem o acordo, você avisou — não combinou.",
 I:"No seu caso, o fato vem embrulhado: você começa pela relação, suaviza o impacto e o pedido sai como sugestão. A pessoa deixa a conversa achando que está tudo bem.",
 S:"No seu caso, o pedido vira pergunta e o fato vira “a gente precisa ver isso”. Diga “preciso que”, com sujeito, verbo e prazo. A sua gentileza está no tom, não na vagueza.",
 C:"No seu caso, sobra fato e falta pedido: você descreve com precisão o que saiu errado e não diz o que quer no lugar. Termine toda crítica pelo que deve acontecer da próxima vez."
};

const ANTI = [
 {t:"“Sempre” e “nunca”", d:"Generalizar transforma um fato discutível em acusação indefensável, e a conversa vira defesa.", cond:p=>p.D>=28||p.C>=30},
 {t:"Pedido disfarçado de pergunta", d:"“Você consegue dar uma olhada nisso?” não é pedido, é possibilidade. Diga o que precisa e quando.", cond:p=>p.S>=28||p.D<=22},
 {t:"Crítica embrulhada em elogio", d:"A pessoa guarda o elogio e descarta o resto. Separe em duas conversas.", cond:p=>p.I>=28||p.S>=30},
 {t:"Falar do jeito de ser em vez do comportamento", d:"“Você é desorganizada” não dá o que fazer. “Essas três entregas vieram sem conferência” dá.", cond:p=>p.C>=28||p.D>=32},
 {t:"Combinar só na conversa", d:"O que não ficou escrito vira uma versão diferente na cabeça de cada um, e a cobrança depois parece injusta.", cond:p=>p.I>=28||p.C<=22},
 {t:"Cobrar no grupo o que é de uma pessoa só", d:"Quem errou se expõe, quem acertou se ofende, e ninguém muda.", cond:p=>p.D>=30||p.I>=32},
 {t:"Adiar para a próxima reunião", d:"Feedback perde valor por dia de atraso. Depois de uma semana, vira cobrança de coisa velha.", cond:p=>p.S>=28||p.D<=24},
 {t:"Reclamar para terceiros antes de falar com a pessoa", d:"Destrói mais confiança do que qualquer cobrança dura feita direto.", cond:()=>true}
];

const PERGUNTAS = [
 {q:"Você já disse, com todas as letras, o que espera de cada pessoa da equipe?", d:"Se a resposta for “acho que sim”, é não. Expectativa não dita é expectativa não cobrável.", cond:p=>p.C<=26||p.I>=30},
 {q:"Alguém da sua equipe recebeu de você um não claro nos últimos 30 dias?", d:"Líder que nunca diz não ou não está sendo demandado, ou está aceitando tudo e repassando o custo para a equipe.", cond:p=>p.S>=28||p.D<=24},
 {q:"Quando foi a última vez que você ensinou algo, em vez de resolver?", d:"Se você não lembra, a equipe está parada no mesmo nível e a causa não está nela.", cond:p=>p.D>=30||p.C>=32},
 {q:"Existe alguma pendência sua travando o trabalho de alguém agora?", d:"Boa parte do atraso de equipe tem origem na mesa do líder, não na do liderado.", cond:p=>p.C>=30||p.I>=30},
 {q:"Você consegue citar uma coisa em que cada liderado é melhor que você?", d:"Se não consegue, ou você não conhece a equipe, ou tem dificuldade em admitir isso.", cond:()=>true},
 {q:"Alguém da sua equipe tocaria a área por duas semanas sem você?", d:"Se a resposta é não, o que você tem não é uma equipe formada: é um grupo de ajudantes.", cond:()=>true},
 {q:"Quando alguém te traz um problema, qual é a sua primeira reação visível?", d:"Se for suspiro, pressa ou correção, a próxima pessoa vai esconder o problema até ele estourar.", cond:p=>p.D>=30||p.C>=30},
 {q:"Você sabe o que cada pessoa da sua equipe quer para os próximos dois anos?", d:"Sem isso você está desenvolvendo no escuro, e o plano que você monta serve a você, não a ela.", cond:p=>p.D>=28||p.C>=28},
 {q:"Qual foi a última decisão que você tomou e a equipe soube o porquê?", d:"Decisão sem porquê é obedecida uma vez e questionada em silêncio todas as outras.", cond:p=>p.I<=24||p.D>=30},
 {q:"Você já pediu desculpas a alguém da equipe por algo que fez como líder?", d:"Quem nunca errou aos próprios olhos não recebe feedback verdadeiro de ninguém.", cond:p=>p.D>=30||p.C>=32}
];

const DIFICULDADE = {
 D:{D:"Dois perfis executores disputam o volante. A sua dificuldade é não transformar cada divergência em queda de braço: ela não recua, e você também não.",
    I:"A sua dificuldade é a paciência com o processo social dela. Você quer o ponto; ela precisa do contexto e da relação primeiro. Cortar isso te economiza cinco minutos e te custa o engajamento dela.",
    S:"A sua dificuldade é o ritmo. Você decide e já está na próxima; ela ainda está absorvendo a anterior. O silêncio dela não é concordância, é processamento, e você costuma seguir em frente antes de descobrir isso.",
    C:"A sua dificuldade é a tolerância ao detalhe. O que ela chama de conferência você chama de demora. Sem combinar o nível aceitável, vocês vão discutir prazo todo mês quando o assunto real é critério."},
 I:{D:"A sua dificuldade é a secura dela. Você lê como falta de jogo de cintura o que é só economia de palavras, e acaba investindo em aquecer a relação quando ela só queria a instrução.",
    I:"A dificuldade de vocês dois é a mesma: conversa ótima, combinado nenhum. Ninguém nessa dupla registra, cobra data ou fecha assunto por natureza.",
    S:"A sua dificuldade é a cobrança. A relação é confortável, ela não reclama, e por isso a conversa dura nunca acontece. Você confunde ausência de atrito com tudo certo.",
    C:"A sua dificuldade é a frieza aparente dela diante do seu entusiasmo. Ela não está contra a ideia: está esperando o dado. Vender mais alto não funciona com ela; mostrar o critério, sim."},
 S:{D:"A sua dificuldade é o confronto. Ela discorda na sua frente, em voz alta, e você recua para preservar o clima. Esse perfil não lê o seu recuo como educação: lê como ausência de posição.",
    I:"A sua dificuldade é segurar o foco dela sem parecer controlador. Ela abre frentes, você não interrompe, e as duas coisas juntas viram muita coisa começada e pouca terminada.",
    S:"A dificuldade de vocês dois é que nenhum nomeia o problema. A convivência é boa e os assuntos difíceis simplesmente não entram em pauta.",
    C:"A sua dificuldade é dizer “está bom, pode sair”. Ela busca a perfeição, você não quer pressionar, e a entrega atrasa sem que nenhum dos dois tenha decidido isso."},
 C:{D:"A sua dificuldade é aceitar que ela decide com menos informação do que você precisaria. Para você é precipitação; para ela, é o trabalho andando. Combine os dados mínimos ou você trava o ritmo dela.",
    I:"A sua dificuldade é o informal. Ela combina conversando, você precisa de registro, e cada um acha que o outro complica. Peça o registro sem transformar a relação em auditoria.",
    S:"A sua dificuldade é perceber o desconforto dela. Ela não contesta o seu critério, apenas vai ficando mais lenta. Quando você nota, já é desânimo e não mais dificuldade técnica.",
    C:"A dificuldade de vocês dois é declarar pronto. O padrão sobe junto, a revisão vira ritual e a entrega atrasa por excesso de zelo somado."}
};

const DIF_SEC = {
 D:"O apoio de Dominância dela aumenta o atrito quando você insiste: ela devolve.",
 I:"O apoio de Influência dela faz com que ela leve a conversa para o lado pessoal mais rápido do que você espera.",
 S:"O apoio de Estabilidade dela faz com que ela concorde na hora e discorde depois, em silêncio.",
 C:"O apoio de Conformidade dela faz com que ela guarde os seus erros de critério e os traga todos de uma vez."
};

const VERBOS = [
 {k:"comunicar", t:"Comunicar",
  ela:{D:"direto, em poucas frases e com a conclusão primeiro",I:"conversa antes do conteúdo e espaço real para ela responder",S:"tempo para absorver e aviso antes de qualquer mudança",C:"contexto, critério e zero improviso"},
  voce:{D:"Baixe o ritmo e termine com uma pergunta aberta, esperando a resposta inteira.",I:"Fale menos e feche por escrito.",S:"Diga o incômodo no mesmo dia, sem amortecer até ele sumir.",C:"Comece pela conclusão e deixe a análise para quem pedir."}},
 {k:"treinar", t:"Treinar",
  ela:{D:"aprende errando em coisa pequena; aviso prévio não ensina esse perfil",I:"aprende conversando e explicando de volta; peça que ela conte o que entendeu",S:"aprende com repetição e com a garantia de que errar ali não terá custo",C:"aprende com passo a passo escrito e com o critério do que é aceitável"},
  voce:{D:"Reserve tempo para ensinar em vez de resolver: é o que você menos faz naturalmente.",I:"Transforme o que ensinou em material escrito, ou o treino se perde na próxima semana.",S:"Dê o desafio seguinte antes de ela se sentir pronta, senão ela fica no mesmo nível por anos.",C:"Aceite acerto de 80% durante o treino, ou ela aprende a ter medo de entregar."}},
 {k:"liderar", t:"Liderar",
  ela:{D:"espaço de decisão, com limites explícitos",I:"propósito e presença: some uma semana e ela desengata",S:"constância e previsibilidade para saber onde pisa",C:"regras estáveis e um líder que cumpre o próprio padrão"},
  voce:{D:"Dê o porquê junto com a direção.",I:"Seja previsível: a sua energia oscila mais do que você percebe.",S:"Assuma a posição mesmo sem consenso; a omissão também é uma mensagem.",C:"Lidere a pessoa, não o processo: nem tudo que falha é falha de método."}},
 {k:"delegar", t:"Delegar",
  ela:{D:"o resultado e a data; o caminho é dela",I:"o porquê e quem depende daquilo",S:"aviso com antecedência e a certeza de que terá apoio",C:"o critério entregue junto com a tarefa"},
  voce:{D:"Não reabra o que já delegou.",I:"Escreva o combinado ao fim da conversa, sempre.",S:"Delegue de verdade: não assuma de volta quando ela demorar.",C:"Não revise cada versão; combine um único ponto de revisão."}},
 {k:"cobrar", t:"Cobrar",
  ela:{D:"aceita cobrança direta e perde o respeito por quem rodeia",I:"precisa que você separe a pessoa do problema na primeira frase",S:"precisa ser perguntada: ela não vai dizer sozinha que não dá",C:"precisa de fato e número; sem evidência, lê como impressão sua"},
  voce:{D:"Cobre o resultado, não o jeito de trabalhar.",I:"Cobre na data combinada, mesmo com a relação boa.",S:"Cobre sem pedir desculpas por estar cobrando.",C:"Peça a mudança; não basta apontar o erro."}},
 {k:"desenvolver", t:"Desenvolver",
  ela:{D:"desafio maior e responsabilidade visível",I:"exposição, público e gente",S:"dominar algo de ponta a ponta e ser reconhecida pela constância",C:"profundidade técnica e autoridade sobre o critério"},
  voce:{D:"Pergunte o que ela quer em vez de decidir o próximo passo por ela.",I:"Transforme a conversa de desenvolvimento em plano com data.",S:"Empurre: o seu perfil protege demais e desenvolve de menos.",C:"Desenvolva também o que não é técnico; técnica ela já tem."}}
];

const RISCO_SEMLIDER = {
 D:"ela assume o espaço vazio. Em pouco tempo estará decidindo o que não é dela, e o conflito não será com você: será com as colegas.",
 I:"ela procura reconhecimento em outro lugar — outro setor, outra liderança, outra empresa. Esse perfil não reclama: desengata aos poucos e sai de uma vez.",
 S:"ela continua entregando, em silêncio, abaixo do que poderia. Não vai avisar que está desmotivada, e quando avisar já terá decidido sair.",
 C:"ela se fecha no próprio método e para de colaborar. A entrega continua correta e o setor perde tudo o que ela saberia melhorar."
};

const SCRIPTS = {
 prazo:{titulo:"Quando o prazo está em risco",
  D:"“Preciso que isso esteja pronto na sexta. Se você vir que não fecha, me avise na quarta, não na sexta.” Com ela, prazo com motivo e autonomia no meio funciona melhor que acompanhamento.",
  I:"“Combinamos sexta. Vou te chamar na quarta só para ver como está.” Marque o acompanhamento na agenda na frente dela, senão vira intenção.",
  S:"“Preciso disso na sexta. Dá para fazer nesse prazo? Se tiver outra coisa concorrendo, me diga agora que eu ajusto.” Ela não vai dizer que não dá se você não perguntar.",
  C:"“Preciso na sexta, no nível de detalhe que combinamos para esse tipo de entrega. Se faltar informação, me avise até quarta.” Sem definir o nível, ela entrega tarde buscando perfeição.",
  sec:{D:"Como tem Dominância de apoio, aceita que você devolva o problema do prazo para ela resolver.",
       I:"Como tem Influência de apoio, confirme por escrito: no verbal ela sai confiante e você sai sem data.",
       S:"Como tem Estabilidade de apoio, dê o aviso com antecedência; prazo em cima da hora derruba a entrega dela.",
       C:"Como tem Conformidade de apoio, diga o que pode ficar de fora para caber no prazo."}},
 erro:{titulo:"Quando precisa corrigir um erro",
  D:"“Isso saiu errado aqui. O impacto foi esse. Como você resolve?” Direto, com o fato na mesa e a solução devolvida a ela.",
  I:"“Preciso te falar de uma coisa que saiu errada. Não é sobre você, é sobre esse processo.” Separe a pessoa do erro logo na primeira frase, ou ela se fecha.",
  S:"Chame em particular: “queria conversar sobre uma coisa, e começo dizendo que a nossa relação está tranquila”. Ela leva crítica para o pessoal; o enquadramento vem antes do conteúdo.",
  C:"“Esse ponto saiu fora do critério que combinamos. Olha o exemplo.” Com ela, crítica sem evidência concreta é rebatida ou ignorada.",
  sec:{D:"Com Dominância de apoio, ela vai querer rebater na hora. Deixe rebater e volte ao fato.",
       I:"Com Influência de apoio, feche a conversa reafirmando a relação, ou ela rumina por dias.",
       S:"Com Estabilidade de apoio, termine dizendo explicitamente que está resolvido.",
       C:"Com Conformidade de apoio, ela vai querer saber onde errou exatamente. Mostre o ponto, não a impressão."}},
 reconhecer:{titulo:"Quando precisa reconhecer",
  D:"“Esse resultado foi seu.” Reconheça o resultado, não o esforço: esforço sem resultado soa como consolo para esse perfil.",
  I:"Reconheça na frente das outras pessoas, com o nome dela e o que exatamente ela fez. Vale mais do que qualquer outro incentivo.",
  S:"Em particular e com sinceridade: “reparei que você segurou isso sozinha nas últimas semanas”. Exposição pública constrange esse perfil.",
  C:"Reconheça o critério, não o esforço: “a sua conferência pegou um erro que teria custado caro”. Precisão elogiada é o que a motiva.",
  sec:{D:"Com Dominância de apoio, acrescente um desafio ao reconhecimento: é assim que ela ouve que confia nela.",
       I:"Com Influência de apoio, o reconhecimento em público rende o dobro.",
       S:"Com Estabilidade de apoio, repita o reconhecimento mais de uma vez; ela desconta a primeira.",
       C:"Com Conformidade de apoio, seja específico: elogio genérico ela descarta."}},
 delegar:{titulo:"Quando for passar algo novo",
  D:"Dê o resultado esperado e saia da frente: “o objetivo é esse, a data é essa, o caminho é seu”.",
  I:"Explique o porquê e quem mais depende disso. Ela se move por propósito e por gente, não por tarefa.",
  S:"Avise com antecedência e explique a mudança: “vou te passar isso a partir do mês que vem, queria te contar antes”.",
  C:"Entregue o critério junto com a tarefa. Sem saber o que é aceitável, ela não começa ou refaz três vezes.",
  sec:{D:"Com Dominância de apoio, defina o limite da autonomia dela, ou ela amplia o escopo sozinha.",
       I:"Com Influência de apoio, peça que ela te conte o plano em voz alta antes de começar.",
       S:"Com Estabilidade de apoio, garanta que ela sabe a quem recorrer se travar.",
       C:"Com Conformidade de apoio, diga até onde o detalhe importa nessa tarefa específica."}},
 desempenho:{titulo:"Quando o desempenho está abaixo",
  D:"“O resultado está abaixo do combinado. Quero entender o que está travando e o que você precisa de mim.” Não suavize: ela respeita quem é direto.",
  I:"“Preciso da sua ajuda para entender uma coisa.” Comece pela conversa, chegue ao número e termine com um combinado curto e escrito.",
  S:"Pergunte antes de concluir. Queda nesse perfil quase sempre tem causa externa que ela não contou por não querer incomodar.",
  C:"Leve os dados: “nos últimos dois meses o indicador foi esse. O que mudou?”. Sem número, ela acha que é impressão sua.",
  sec:{D:"Com Dominância de apoio, peça que ela proponha o plano de recuperação e a data.",
       I:"Com Influência de apoio, cuide para que a conversa não vire apenas desabafo: feche com um número.",
       S:"Com Estabilidade de apoio, pergunte duas vezes; na primeira ela diz que está tudo bem.",
       C:"Com Conformidade de apoio, combine como vocês vão medir a recuperação."}}
};

const RELACAO = {
 D:{aproximar:"Fale de meta, de resultado e de desafio. Peça a opinião dela sobre algo difícil: ela se aproxima de quem a leva a sério, não de quem a agrada.",
    quebra:"Decidir por ela, revisar o que já foi decidido, ou cobrar na frente das outras.",
    ritmo:"Conversas curtas e frequentes. Reunião longa sem decisão afasta."},
 I:{aproximar:"Converse sobre o que está acontecendo com ela, não só sobre a entrega. Cinco minutos antes do assunto mudam a conversa inteira.",
    quebra:"Ignorar a contribuição dela em público, ou corrigir na frente da equipe.",
    ritmo:"Contato frequente e informal. Sumir por duas semanas é lido como desinteresse."},
 S:{aproximar:"Constância vale mais que intensidade. Um contato semanal no mesmo dia constrói mais confiança do que uma conversa longa por mês.",
    quebra:"Mudança sem aviso, promessa não cumprida e conflito exposto.",
    ritmo:"Previsível. Ela precisa saber quando vai falar com você."},
 C:{aproximar:"Demonstre que você entende o trabalho dela. Pergunte sobre o critério, não só sobre o prazo.",
    quebra:"Pedir pressa sem explicar o motivo, e passar por cima do processo que ela construiu.",
    ritmo:"Combinado e com pauta. Ela se prepara para conversar e detesta ser pega de surpresa."}
};

const DESENV = {
 D:"assumir posição e decidir sem esperar autorização",
 I:"comunicar o andamento e pedir ajuda cedo, em vez de resolver calada",
 S:"sustentar a rotina e terminar o que começou antes de abrir frente nova",
 C:"conferir antes de entregar e registrar o que ficou combinado"
};

const SOMBRA_P = {
 D:"a mão pesada. Sob pressão, a objetividade dela vira impaciência, a cobrança vira tom e a decisão vira imposição. Ela costuma não perceber, porque do lado dela foi apenas eficiência.",
 I:"o encanto no lugar do combinado. Sob pressão ela convence em vez de acordar, promete mais do que cabe e escapa da conversa difícil trocando de assunto. Quem fala com ela sai animado e sem saber o que fazer.",
 S:"a passividade com cara de paciência. Sob pressão ela aceita o inaceitável, engole o que deveria dizer e acumula. O que aparece depois é frieza, afastamento ou uma reação desproporcional ao episódio.",
 C:"o julgamento silencioso. Sob pressão ela se fecha, vira juíza do trabalho dos outros e passa a tratar erro como falha de caráter. Quem trabalha ao lado sente que está sendo avaliado e para de arriscar."
};

const SOMBRA_MIX_P = {
 D:{I:"Com Influência de apoio, a dureza vem embalada em simpatia: ela atropela e a sala ri junto. Quem foi atropelado não ri, e não costuma dizer.",
    S:"Com Estabilidade de apoio, ela alterna: segura por muito tempo e cobra tudo de uma vez. Para quem está ao lado, parece que ela virou outra pessoa do nada.",
    C:"Com Conformidade de apoio, a cobrança vem com a prova na mão. É difícil de contestar e, por isso mesmo, constrange mais do que ela imagina."},
 I:{D:"Com Dominância de apoio, a simpatia tem dente: contrariada, o mesmo humor vira ironia.",
    S:"Com Estabilidade de apoio, ela evita o conflito duas vezes: pela relação e pelo clima. O problema só aparece quando já é tarde.",
    C:"Com Conformidade de apoio, ela oscila entre empolgar e cobrar detalhe. Quem trabalha com ela não sabe qual das duas vai encontrar no dia."},
 S:{D:"Com Dominância de apoio, ela segura muito e depois age sozinha, sem avisar. A virada é sentida como quebra de combinado.",
    I:"Com Influência de apoio, ela transforma o desconforto em conversa agradável. Todos saem bem da sala e nada muda.",
    C:"Com Conformidade de apoio, ela registra a insatisfação em vez de falar dela. Quando a conversa enfim acontece, ela tem uma lista e o outro tem um susto."},
 C:{D:"Com Dominância de apoio, o critério dela vira regra inegociável. Quem discorda não está debatendo: está errado.",
    I:"Com Influência de apoio, ela critica com graça. A piada sobre o erro circula, e quem errou lembra dela por meses.",
    S:"Com Estabilidade de apoio, ela não discute: desiste da pessoa em silêncio. O outro continua ali sem saber que já foi descartado."}
};

const SOMBRA_SEM_P = "Como o perfil é concentrado num fator só, esse lado aparece sempre do mesmo jeito. É previsível, e as pessoas ao redor já aprenderam a se proteger dele — o que significa que falam menos com ela do que ela imagina.";

const SOMBRA_EQ_P = "Como nenhum fator domina o perfil, esse lado muda conforme o dia e a pressão. Para quem trabalha junto isso é mais difícil que um comportamento duro e constante: ninguém consegue prever qual versão vai aparecer.";

const SOMBRA_FALTA_P = {
 D:"E como Dominância é o fator mais fraco dela, isso raramente aparece como enfrentamento: aparece como ausência. Ela sai da decisão e deixa o peso para outra pessoa.",
 I:"E como Influência é o fator mais fraco dela, isso aparece mudo. Ela se fecha, para de explicar, e quem está ao redor preenche o silêncio com a pior hipótese.",
 S:"E como Estabilidade é o fator mais fraco dela, isso aparece como oscilação: o humor e a prioridade mudam, e quem depende dela gasta energia tentando prever.",
 C:"E como Conformidade é o fator mais fraco dela, isso aparece como régua móvel: o que valeu ontem não vale hoje, e quem trabalha junto não acerta porque o alvo se mexe."
};

const GATILHO = {
 D:"Prazo apertado, decisão travada por outra pessoa, ou ter que repetir a mesma orientação.",
 I:"Sentir-se não reconhecida, uma conversa que ficou mal resolvida, ou excesso de tarefa solitária e repetitiva.",
 S:"Mudança sem aviso, conflito aberto por perto, ou o acúmulo de coisas que ela não disse.",
 C:"Trabalho entregue fora do critério, pressa imposta, ou ter que decidir sem informação suficiente."
};

const ANTIDOTO = {
 D:"Perguntar antes de concluir e dar o porquê junto com a orientação. Nomear a própria pressa em voz alta já reduz metade do efeito sobre os outros.",
 I:"Fechar por escrito o que foi conversado, e dizer o problema em uma frase antes de qualquer rodeio.",
 S:"Dizer o incômodo no dia em que ele aparece, em uma frase, mesmo sem ter a solução pronta.",
 C:"Dizer o que está bom antes de apontar o que falta, e pedir a mudança em vez de apenas sinalizar o erro."
};

const DEVOL_SOMBRA = {
 D:"Vá direto e traga um exemplo recente. Esse perfil aceita a crítica quando ela vem com fato e sem rodeio, e rejeita quando vem embrulhada.",
 I:"Comece deixando claro que a relação está preservada e separe a pessoa do comportamento já na primeira frase, ou ela só vai ouvir a parte ruim.",
 S:"Reserve tempo e diga que a conversa não é advertência. Esse perfil leva crítica para o pessoal e precisa do enquadramento antes do conteúdo.",
 C:"Leve evidência. Sem exemplo concreto e com data, esse perfil trata a observação como impressão e descarta."
};

const SETORES_LISTA = ["Administrativo", "BPO", "Comercial", "Contábil", "Financeiro", "Fiscal", "Operacional", "Pessoal", "Qualidade", "Recepção", "RH", "Societário", "Sucesso do Cliente", "TI", "Processo seletivo"];

const MIN_REF = 4; // abaixo disso a média do setor não é confiável

function toPct(obj){ // inteiros somando 100
  const tot=K.reduce((a,k)=>a+Math.max(0,obj[k]),0)||1;
  const ex=K.map(k=>Math.max(0,obj[k])/tot*100), fl=ex.map(Math.floor);
  let left=100-fl.reduce((a,b)=>a+b,0);
  ex.map((v,i)=>[v-fl[i],i]).sort((a,b)=>b[0]-a[0]).forEach(([_,i])=>{if(left>0){fl[i]++;left--;}});
  const r={};K.forEach((k,i)=>r[k]=fl[i]);return r;
}

const rankOf = pct=>K.slice().sort((a,b)=>pct[b]-pct[a]);

function profileName(pct){
  const r=rankOf(pct), p=r[0], s=r[1];
  const hasSec=pct[s]>=22 && pct[s]>=pct[p]*0.6;
  return {p,s:hasSec?s:null,nome:hasSec?COMBO[p+s]:F[p].perfil};
}

function pearson(a,b){
  const n=a.length, ma=a.reduce((x,y)=>x+y,0)/n, mb=b.reduce((x,y)=>x+y,0)/n;
  let num=0,da=0,db=0; for(let i=0;i<n;i++){num+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)**2;db+=(b[i]-mb)**2;}
  return (da&&db)?num/Math.sqrt(da*db):0;
}

function dist(a,b){ return Math.round(K.reduce((x,k)=>x+Math.abs(a[k]-b[k]),0)/2); }

function mediaPct(lista){
  if(!lista.length) return null;
  const o={D:0,I:0,S:0,C:0};
  lista.forEach(p=>K.forEach(k=>o[k]+=p[k]));
  K.forEach(k=>o[k]=o[k]/lista.length);
  return toPct(o);
}

function assinatura(X){
  const r=rankOf(X.finalPct), p=r[0], s=r[1], baixo=r[3], v=X.finalPct[p];
  const temSec = X.finalPct[s]>=22 && X.finalPct[s]>=v*0.6;
  const inten = v>=40?"muito marcado":v>=34?"marcado":v>=28?"moderado":"equilibrado";
  return {p,s:temSec?s:null,baixo,v,inten,vb:X.finalPct[baixo],pct:X.finalPct};
}

function tensoesDe(X){ return [].concat(...K.map(k=>X.c1.tens[k])); }

function computeReport(d){
  const s1=new Set(d.p1.sel), s2=new Set(d.p2.sel);
  function count(set){const raw={D:0,I:0,S:0,C:0},tens={D:[],I:[],S:[],C:[]};BASE.forEach(a=>{if(set.has(a.w)){raw[a.f]++;if(a.t)tens[a.f].push(a.w);}});return{raw,tens};}
  const c1=count(s1), c2=count(s2);
  const listPct=toPct(c1.raw), ambPct=toPct(c2.raw);
  // escolha forçada — só existe nas avaliações antigas
  const hasFC=Array.isArray(d.fc)&&d.fc.length>0;
  const mais={D:0,I:0,S:0,C:0}, menos={D:0,I:0,S:0,C:0};
  const main=hasFC?d.fc.filter(a=>!a.rep):[], reps=hasFC?d.fc.filter(a=>a.rep):[];
  main.forEach(a=>{mais[a.mais]++;menos[a.menos]++;});
  const net={}; K.forEach(k=>net[k]=mais[k]-menos[k]);
  const fcPct=toPct(Object.fromEntries(K.map(k=>[k,net[k]+main.length])));
  // estica a escala da escolha forçada para ficar comparável com a lista
  const fcStretch=toPct(Object.fromEntries(K.map(k=>[k,Math.max(0,(fcPct[k]-12.5))])));
  // teste 1 = lista de palavras + escolha forçada
  const t1Pct=hasFC?toPct(Object.fromEntries(K.map(k=>[k,listPct[k]*0.5+fcStretch[k]*0.5]))):listPct;
  // teste 2 = ordenação dos 10 grupos (4/3/2/1 por linha, total 100)
  let t2Pct=null, conv=null, t2avg=0, t2Split=null;
  if(Array.isArray(d.t2)&&d.t2.length){
    const raw={D:0,I:0,S:0,C:0};
    d.t2.forEach(r=>r.seq.forEach((f,i)=>{raw[f]+=4-i;}));
    t2Pct=toPct(raw);
    conv=Math.round(100-K.reduce((a,k)=>a+Math.abs(t1Pct[k]-t2Pct[k]),0)/2);
    t2avg=d.t2.reduce((a,r)=>a+r.ms,0)/d.t2.length;
    const half=par=>{const o={D:0,I:0,S:0,C:0};d.t2.filter((_,i)=>i%2===par).forEach(r=>r.seq.forEach((f,i)=>{o[f]+=4-i;}));return toPct(o);};
    const A=half(0), B=half(1);
    t2Split=Math.round(100-K.reduce((a,k)=>a+Math.abs(A[k]-B[k]),0)/2);
  }
  const finalPct = t2Pct ? toPct(Object.fromEntries(K.map(k=>[k,t1Pct[k]*0.5+t2Pct[k]*0.5]))) : t1Pct;
  let repHits=0,repTot=0;
  reps.forEach(r=>{const o=main.find(a=>a.g===r.g); if(o){repTot+=2; if(o.mais===r.mais)repHits++; if(o.menos===r.menos)repHits++;}});
  const repCons=repTot?Math.round(repHits/repTot*100):null;
  const r=pearson(K.map(k=>listPct[k]),K.map(k=>net[k]));
  const topList=rankOf(listPct)[0], fcRank=K.slice().sort((a,b)=>net[b]-net[a]);
  const agreeTop = topList===fcRank[0] ? 2 : (fcRank.slice(0,2).includes(topList) ? 1 : 0);
  const fcAvg=main.length?main.reduce((a,b)=>a+b.ms,0)/main.length:0;

  // indicadores de validade
  const flags=[]; let conf=100;
  const add=(pts,txt,lvl)=>{conf-=pts;flags.push({txt,lvl:lvl||"warn"});};
  [[d.p1,"etapa 1"],[d.p2,"etapa 2"]].forEach(([p,lb])=>{
    if(p.ms<40000) add(15,`A ${lb} foi respondida muito rápido (${fmt(p.ms)}), o que indica pouca reflexão.`);
    if(p.ms>900000) add(10,`A ${lb} levou mais de 15 minutos (${fmt(p.ms)}), sinal de interrupções ou excesso de autoanálise.`);
    if(p.sel.length>36) add(15,`Na ${lb} foram marcadas ${p.sel.length} palavras. Marcar quase tudo reduz a diferenciação do perfil.`);
    if(p.unmarks>=8) add(5,`Na ${lb} houve ${p.unmarks} desmarcações, sinal de hesitação.`);
  });
  const ctrl=CONTROL.filter(w=>s1.has(w));
  if(ctrl.length>=2) add(25,`Marcou ${ctrl.length} palavras de controle (${ctrl.join(", ").toLowerCase()}). São virtudes improváveis: há forte indício de tentativa de passar uma imagem ideal.`,"bad");
  else if(ctrl.length===1) add(10,`Marcou uma palavra de controle (${ctrl[0].toLowerCase()}), leve indício de busca por imagem ideal.`);
  const posCount=d.p1.sel.filter(w=>FACT[w]&&!FACT[w].t).length, tensCount=d.p1.sel.filter(w=>FACT[w]&&FACT[w].t).length;
  if(tensCount===0 && posCount>=12) add(10,"Não se reconheceu em nenhuma característica negativa, mesmo marcando muitas positivas. Pode indicar autoimagem idealizada.");
  const contr=CONTRA.filter(([a,b])=>s1.has(a)&&s1.has(b));
  if(contr.length) add(Math.min(15,contr.length*5),`Marcou características opostas ao mesmo tempo: ${contr.map(p=>p.join(" e ").toLowerCase()).join("; ")}.`);
  const inter=d.p1.sel.filter(w=>s2.has(w)).length, uni=new Set([...d.p1.sel,...d.p2.sel]).size;
  if(uni&&inter/uni>0.9) add(10,"As etapas 1 e 2 ficaram quase idênticas: a pessoa pode não ter diferenciado quem é do que o ambiente espera.");
  if(K.every(k=>Math.abs(listPct[k]-25)<=5)) add(10,"Os quatro fatores ficaram equilibrados na lista de palavras, o que dificulta apontar uma tendência dominante.");
  if(hasFC){
  if(fcAvg && fcAvg<2500) add(20,`Os blocos de escolha forçada foram respondidos em média em ${(fcAvg/1000).toFixed(1)}s, rápido demais para leitura das quatro palavras. Há indício de respostas aleatórias.`,"bad");
  if(fcAvg>60000) add(5,"Os blocos de escolha forçada levaram em média mais de um minuto cada, sinal de excesso de deliberação.");
  if(agreeTop===0) add(15,`O fator dominante na lista (${F[topList].nome}) não aparece entre os dois principais na escolha forçada. A autoimagem declarada não se confirma quando a pessoa precisa escolher.`,"bad");
  if(r<0) add(10,"A lista de palavras e a escolha forçada apontam em direções opostas.");
  if(repCons!==null && repCons<50) add(15,`Nos blocos de controle (as mesmas ideias apresentadas com outras palavras), a pessoa manteve só ${repCons}% das escolhas. Baixa consistência interna.`,"bad");
  }
  if(t2Split!==null && t2Split<60) add(15,`As dez perguntas de ordenação não foram respondidas de forma coerente entre si (consistência interna de ${t2Split}%). O resultado do segundo teste é instável.`,"bad");
  if(d.focus && (d.focus.blurs>=3 || d.focus.awayMs>60000)) add(10,`Saiu da página ${d.focus.blurs} vez(es) durante a avaliação, somando ${fmt(d.focus.awayMs)} fora. Pode indicar consulta externa ou interrupções.`);
  if(d.attempts>1) add(10,`A avaliação foi iniciada ${d.attempts} vezes antes de ser concluída.`);
  if(t2Pct){
    const r1=rankOf(t1Pct), r2=rankOf(t2Pct), a=r1[0], b=r2[0];
    // margem do 1o sobre o 2o fator: com margem pequena, o "dominante" é ruído
    const m1=t1Pct[r1[0]]-t1Pct[r1[1]], m2=t2Pct[r2[0]]-t2Pct[r2[1]];
    const dominanteReal = m1>=6 && m2>=6;
    if(a!==b && conv<85 && dominanteReal)
      add(15,`Os dois testes apontaram fatores dominantes diferentes: ${F[a].nome} no teste das palavras e ${F[b].nome} no teste de ordenação. O perfil final é o equilíbrio entre eles, mas precisa ser confirmado em conversa.`,"bad");
    else if(a!==b && conv<85)
      add(5,`Os testes apontaram dominantes diferentes (${F[a].nome} e ${F[b].nome}), mas por margem pequena: ${m1} e ${m2} pontos sobre o segundo fator. Num perfil equilibrado o dominante tem pouco significado.`);
    else if(a!==b)
      add(0,`Os dois testes praticamente coincidem (convergência de ${conv}%). Os dominantes só diferem porque o perfil é equilibrado: a vantagem do primeiro fator é de apenas ${m1} e ${m2} pontos sobre o segundo. Isso não reduz a confiabilidade da resposta.`,"ok");
    else if(conv<70) add(10,`Os dois testes concordam no fator dominante, mas divergem na intensidade (convergência de ${conv}%).`);
    if(t2avg&&t2avg<4000) add(15,`As perguntas de ordenação foram respondidas em média em ${(t2avg/1000).toFixed(1)}s, rápido demais para ler os quatro grupos.`,"bad");
  }
  conf=Math.max(0,Math.min(100,conf));
  const confLbl = conf>=80?"Alta":conf>=60?"Moderada":"Baixa";

  const gap=K.reduce((a,k)=>a+Math.abs(finalPct[k]-ambPct[k]),0)/2;
  return {s1,s2,c1,listPct,ambPct,fcPct,fcStretch,t1Pct,t2Pct,conv,t2avg,t2Split,hasFC,finalPct,net,mais,menos,repCons,r,agreeTop,fcAvg,flags,conf,confLbl,ctrl,
          prof:profileName(finalPct),profA:profileName(ambPct),adequacao:Math.round(100-gap),gap,exig:d.p2.sel.length/Math.max(1,d.p1.sel.filter(w=>FACT[w]).length)};
}

function decodeCode(code){
  const raw=decodeURIComponent(escape(atob(code.trim().replace(/\s+/g,"").replace(/-/g,"+").replace(/_/g,"/"))));
  const p=raw.split("|");
  if(p[0]!=="1"&&p[0]!=="2"&&p[0]!=="3") throw new Error("formato");
  const v2=p[0]==="2"||p[0]==="3";
  const empresa=v2?p[2]:"";
  const o=v2?1:0; // deslocamento dos campos quando o código traz a empresa
  if(p.length<9+o) throw new Error("formato");
  const L1=BASE.map(a=>a.w).concat(CONTROL), L2=BASE.map(a=>a.w);
  const unbits=(str,list)=>{let b=0n;for(const ch of str){const v=parseInt(ch,36);if(isNaN(v))throw new Error("formato");b=b*36n+BigInt(v);}return list.filter((_,i)=>(b>>BigInt(i))&1n);};
  const seqs=p[6+o]; if(seqs.length!==T2.length*4) throw new Error("formato");
  const tms=p[8+o].split(",").map(Number), t=p[7+o].split(",").map(Number);
  const t2=[];
  for(let i=0;i<T2.length;i++){
    const seq=seqs.slice(i*4,i*4+4).split("");
    if(new Set(seq).size!==4||seq.some(f=>K.indexOf(f)<0)) throw new Error("formato");
    t2.push({row:i,seq,ms:tms[i]||0});
  }
  return {uid:"externo",source:"codigo",status:"concluido",version:3,attempts:1,
    nome:p[1],empresa,cargo:p[2+o],setor:p[3+o],
    p1:{sel:unbits(p[4+o],L1),ms:t[0],firstMs:t[1],unmarks:t[2]},
    p2:{sel:unbits(p[5+o],L2),ms:t[3],firstMs:t[4],unmarks:t[5]},
    t2, focus:{blurs:t[6]||0,awayMs:t[7]||0}, totalMs:t[8]||0,
    areaDesejada:(p[0]==="3"?(p[10]||""):""), talentos:(p[0]==="3"?Number(p[11]||0):0),
    finishedAt:new Date().toISOString(), updatedAt:new Date().toISOString()};
}

function ehCandidatoTxt(t){ return /processo\s*seletivo|candidat/i.test(String(t||"")); }

function chaveSetor(t){ return String(t||"").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,""); }

function armadilhasLider(XL){
  const p=XL.finalPct, a=[];
  if(p.D<=22||p.S>=32) a.push(["Você não cobra o quanto precisa","Com Dominância em "+p.D+"% e Estabilidade em "+p.S+"%, a sua tendência é adiar a cobrança para preservar a relação. A equipe percebe e calibra o esforço pelo que você aceita, não pelo que você pede. Cobrança adiada vira ressentimento seu e surpresa para o outro."]);
  if(p.C<=22) a.push(["Você cobra o que nunca explicou","Com Conformidade em "+p.C+"%, o critério fica na sua cabeça e não no papel. A equipe entrega errado achando que acertou, e a correção parece injusta porque, do ponto de vista dela, é."]);
  if(p.D>=34&&p.S<=22) a.push(["Você atropela e chama isso de objetividade","Dominância em "+p.D+"% com Estabilidade em "+p.S+"%: o seu ritmo é lido como pressão. As pessoas param de trazer problema cedo, porque trazer problema custa caro."]);
  if(p.I>=32&&p.C<=24) a.push(["Você entusiasma, delega e some","Influência em "+p.I+"% com Conformidade em "+p.C+"%: a conversa é boa, o combinado não é registrado e o acompanhamento não acontece. Da sua parte parece autonomia; da parte da equipe, abandono."]);
  if(p.C>=34&&p.I<=22) a.push(["Você corrige e esquece de reconhecer","Conformidade em "+p.C+"% com Influência em "+p.I+"%: você só fala quando está errado. Para você, silêncio é aprovação; para a equipe, é sinal de que nada agrada."]);
  if(p.D>=32&&p.C<=24) a.push(["Você resolve em vez de formar","Dominância alta com Conformidade baixa: diante do problema, é mais rápido você fazer. Cada vez que faz, a equipe aprende que não precisa aprender."]);
  if(!a.length) a.push(["O seu perfil não aponta uma armadilha óbvia","Nenhuma combinação extrema aparece nos seus números. Isso não significa ausência de ponto cego: significa que ele não aparece no DISC e só vai aparecer no que a sua equipe disser sobre você."]);
  return a;
}

function palavrasNat(d){
  const s1=new Set((d.p1&&d.p1.sel)||[]), r={};
  K.forEach(k=>{ r[k]=WORDS[k].n.filter(w=>s1.has(w)); });
  return r;
}

export { K, WORDS, CONTROL, CONTRA, BASE, PER_FACTOR, FACT, FC, REPEAT, ALT, T2, HEX, F, COMBO, DIMS, DEV, BRIDGE, PESSOA, ATRITO, PAR, LIDER, VOCE_COM, ELA_COM, PACTO, SEC_LIDER, SEM_SEC, EQUILIBRADO, FALTA, TENSAO_ACAO, GAP, SEC_PESSOA, FRACO_DIM, INTENSIDADE_TXT, MATURIDADE, MAT_NUANCE, MAT_SEC, ENGAJA, ENTREGA, ENTREGA_MAT, SOMBRA, SOMBRA_MIX, SOMBRA_SEM, SOMBRA_EQ, SOMBRA_FALTA, DESEST_ALTO, DESEST_BAIXO, SOBRESSAI, ASSERT_VOCE, ANTI, PERGUNTAS, DIFICULDADE, DIF_SEC, VERBOS, RISCO_SEMLIDER, SCRIPTS, RELACAO, DESENV, SOMBRA_P, SOMBRA_MIX_P, SOMBRA_SEM_P, SOMBRA_EQ_P, SOMBRA_FALTA_P, GATILHO, ANTIDOTO, DEVOL_SOMBRA, SETORES_LISTA, MIN_REF, toPct, rankOf, profileName, pearson, dist, mediaPct, assinatura, tensoesDe, computeReport, decodeCode, ehCandidatoTxt, chaveSetor, armadilhasLider, palavrasNat, fmt };
