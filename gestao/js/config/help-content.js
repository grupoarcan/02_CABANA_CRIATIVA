export const HELP_CONTENT = {
  dashboard: {
    monthlyExpense: {
      title: 'Despesa mensal',
      text: 'Aqui entram os custos fixos do ateliê, salários e a depreciação dos equipamentos. Esse valor mostra quanto sua operação precisa sustentar por mês.',
    },
    hourlyRate: {
      title: 'Valor da hora',
      text: 'Esse cálculo mostra quanto custa uma hora real do seu trabalho, considerando sua jornada e toda a estrutura do negócio.',
    },
    stockValue: {
      title: 'Estoque ativo',
      text: 'É o valor investido nos materiais cadastrados. Serve para você enxergar quanto dinheiro está parado em insumos.',
    },
  },

  stock: {
    totalCost: {
      title: 'Custo pago',
      text: 'Informe o valor total pago no pacote, rolo, caixa ou conjunto comprado. O sistema divide esse valor pela quantidade adquirida.',
    },
    quantity: {
      title: 'Quantidade comprada',
      text: 'É a quantidade total que veio no material comprado. Exemplo: 50 folhas, 10 metros, 100 unidades.',
    },
    unitCost: {
      title: 'Custo unitário',
      text: 'Esse é o custo de uma única unidade do material. Ele será usado na ficha técnica dos produtos.',
    },
  },

  company: {
    profile: {
      title: 'Perfil de jornada',
      text: 'Escolha um perfil que se pareça com sua rotina atual. Isso ajuda a ajustar automaticamente os dias trabalhados e as horas por dia.',
    },
    workingDays: {
      title: 'Dias de trabalho',
      text: 'Esses dias representam quando o ateliê realmente funciona. Quanto menos dias você trabalha, maior tende a ser o custo da sua hora.',
    },
    hoursPerDay: {
      title: 'Horas por dia',
      text: 'Considere horas focadas de produção e gestão. Não use um número irreal, porque isso distorce sua precificação.',
    },
    fixedCosts: {
      title: 'Custos fixos',
      text: 'São despesas que existem mesmo sem vendas, como energia, internet, softwares e aluguel.',
    },
    team: {
      title: 'Equipe e pró-labore',
      text: 'Aqui entram salários e também o valor que você quer receber pelo seu trabalho. O sistema usa isso para calcular uma hora técnica saudável.',
    },
    profitTarget: {
      title: 'Margem de lucro',
      text: 'Lucro não é o mesmo que faturamento. Essa margem entra depois do custo total para garantir que o negócio cresça e tenha fôlego.',
    },
  },

  calc: {
    recipe: {
      title: 'Ficha técnica',
      text: 'A ficha técnica mostra exatamente quais materiais entram no produto e em que quantidade. É a base de uma precificação profissional.',
    },
    wasteFactor: {
      title: 'Fator de perda',
      text: 'Esse fator cobre desperdícios, testes, erros de corte, reimpressões e sobras. É uma proteção para você não vender com prejuízo escondido.',
    },
    labor: {
      title: 'Mão de obra',
      text: 'Representa o custo do seu tempo produtivo com base na jornada e no pró-labore configurados.',
    },
    operational: {
      title: 'Despesa operacional',
      text: 'É o rateio dos custos da empresa durante o tempo de produção do item, como internet, energia e depreciação.',
    },
    batch: {
      title: 'Quantidade no lote',
      text: 'Informe quantas unidades serão produzidas nesse cálculo. O sistema usa isso para mostrar o valor total e o preço por unidade.',
    },
    totalCost: {
      title: 'Custo total real',
      text: 'É a soma dos materiais com perda, mão de obra e custo operacional. Esse é o número mínimo que precisa ser coberto.',
    },
    profitValue: {
      title: 'Lucro líquido',
      text: 'Esse valor é o ganho acima do custo total. É ele que ajuda o negócio a crescer, reinvestir e se manter saudável.',
    },
  },

  quotes: {
    quoteText: {
      title: 'Texto do orçamento',
      text: 'Esse texto foi pensado para facilitar o envio no WhatsApp de forma clara, bonita e profissional.',
    },
    pdf: {
      title: 'PDF profissional',
      text: 'O PDF ajuda a transmitir mais valor ao orçamento e deixa o atendimento mais organizado e profissional.',
    },
  },

  premium: {
    lockedModule: {
      title: 'Recurso premium',
      text: 'Esse recurso faz parte de uma camada mais avançada da gestão e pode ser liberado conforme o plano da conta.',
    },
  },
};

export function getHelp(section, key) {
  return HELP_CONTENT?.[section]?.[key] || null;
}