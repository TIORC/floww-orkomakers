// PDIs pré-definidos. Troque pelos modelos reais da empresa: título e objetivos.
export type ModeloPdi = {
  id: string;
  titulo: string;
  objetivos: { descricao: string; prazo: null }[];
};

export const PDI_MODELOS: ModeloPdi[] = [
  {
    id: "lideranca",
    titulo: "Desenvolvimento de Liderança (modelo de exemplo)",
    objetivos: [
      { descricao: "Realizar 1:1 mensal com cada liderado e registrar os combinados", prazo: null },
      { descricao: "Concluir um curso de liderança indicado pelo gestor", prazo: null },
    ],
  },
  {
    id: "tecnico",
    titulo: "Desenvolvimento Técnico (modelo de exemplo)",
    objetivos: [
      { descricao: "Concluir uma certificação ou curso técnico da área", prazo: null },
      { descricao: "Apresentar um projeto ou entrega para o time", prazo: null },
    ],
  },
];
