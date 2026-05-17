export const PLANS = {
  free: {
    key: 'free',
    name: 'Free',
    label: 'Plano Free',
    price: 0,
    priceLabel: 'R$ 0',
    description: 'Para testar o sistema, entender o custo real e sentir a diferença entre calcular no improviso e vender com método.',
    recommendedFor: 'Teste inicial',
    highlight: false,
    features: [
      'Precificação básica para validar custos',
      'Até 30 materiais no estoque',
      'Até 20 produtos cadastrados',
      'Até 15 orçamentos salvos',
      'Resumo inicial do negócio',
    ],
    modules: {
      dashboard: true,
      stock: true,
      company: true,
      calc: true,
      quotes: true,
      premium: true,
      customers: false,
      orders: false,
      reports: false,
      crm: false,
      pdfBranding: false,
      advancedInsights: false,
      whatsappCustomization: false,
      pdfBasicCustomization: false,
      pdfAdvancedCustomization: false,
    },
    limits: {
      materials: 30,
      presets: 20,
      quotes: 15,
      customers: 0,
      orders: 0,
    },
  },

  essencial: {
    key: 'essencial',
    name: 'Essencial',
    label: 'Plano Essencial',
    price: 4.9,
    priceLabel: 'R$ 4,90/mês',
    description: 'Plano fundador de baixo atrito para organizar pedidos, personalizar mensagens no WhatsApp e começar a operar com mais método.',
    recommendedFor: 'Atendimento ágil',
    highlight: false,
    features: [
      'Até 100 orçamentos salvos',
      'Mensagens profissionais por status no WhatsApp',
      'Variáveis automáticas nas mensagens',
      'Campanhas simples e organização comercial',
      'Ideal para começar a atender melhor sem custo alto',
    ],
    modules: {
      dashboard: true,
      stock: true,
      company: true,
      calc: true,
      quotes: true,
      premium: true,
      customers: false,
      orders: false,
      reports: false,
      crm: false,
      pdfBranding: false,
      advancedInsights: false,
      whatsappCustomization: true,
      pdfBasicCustomization: false,
      pdfAdvancedCustomization: false,
    },
    limits: {
      materials: 150,
      presets: 100,
      quotes: 100,
      customers: 0,
      orders: 0,
    },
  },

  profissional: {
    key: 'profissional',
    name: 'Profissional',
    label: 'Plano Profissional',
    price: 9.9,
    priceLabel: 'R$ 9,90/mês',
    description: 'Plano fundador para vender com aparência profissional, liberar PDF básico e acompanhar melhor campanhas, margem e status financeiros.',
    recommendedFor: 'Mais escolhido',
    highlight: true,
    features: [
      'Materiais, produtos e orçamentos praticamente ilimitados',
      'PDF profissional com itens detalhados',
      'Cupom de desconto para campanhas',
      'Margem interna para negociação',
      'Histórico comercial ampliado',
      'Insights de operação e margem',
    ],
    modules: {
      dashboard: true,
      stock: true,
      company: true,
      calc: true,
      quotes: true,
      premium: true,
      customers: false,
      orders: false,
      reports: true,
      crm: false,
      pdfBranding: false,
      advancedInsights: true,
      whatsappCustomization: true,
      pdfBasicCustomization: true,
      pdfAdvancedCustomization: false,
    },
    limits: {
      materials: 9999,
      presets: 9999,
      quotes: 9999,
      customers: 500,
      orders: 500,
    },
  },

  premium: {
    key: 'premium',
    name: 'Premium',
    label: 'Plano Premium',
    price: null,
    priceLabel: 'Lançamento Premium em breve',
    description: 'Plano avançado em preparação para quem quer relatórios, PDF completo, identidade profunda e gestão estratégica do negócio.',
    recommendedFor: 'Gestão e crescimento',
    highlight: false,
    comingSoon: true,
    features: [
      'Base completa do Profissional',
      'PDF com identidade visual avançada',
      'Recursos preparados para relatórios',
      'Base para exportações e análise externa',
      'Dashboard avançado para decisão',
      'Visão de crescimento do negócio',
    ],
    modules: {
      dashboard: true,
      stock: true,
      company: true,
      calc: true,
      quotes: true,
      premium: true,
      customers: false,
      orders: false,
      reports: true,
      crm: false,
      pdfBranding: true,
      advancedInsights: true,
      whatsappCustomization: true,
      pdfBasicCustomization: true,
      pdfAdvancedCustomization: true,
    },
    limits: {
      materials: 9999,
      presets: 9999,
      quotes: 9999,
      customers: 9999,
      orders: 9999,
    },
  },
};

export const PLAN_ORDER = ['free', 'essencial', 'profissional', 'premium'];

export const LEGACY_PLAN_ALIASES = {
  starter: 'essencial',
  standard: 'profissional',
  pro: 'profissional',
  plus: 'premium',
};



export const UPGRADE_TRIGGERS = {
  whatsappCustomization: {
    title: 'Mensagens automáticas avançadas disponíveis no Essencial',
    description: 'Personalize respostas por status, use variáveis automáticas e envie mensagens com aparência profissional sem escrever tudo do zero.',
    value: 'Ganhe velocidade no atendimento e reduza mensagens repetitivas no WhatsApp.',
    minPlan: 'essencial',
  },
  quoteWhatsapp: {
    title: 'WhatsApp profissional disponível no Essencial',
    description: 'Transforme cada status em uma mensagem pronta com cliente, itens, prazo e total preenchidos automaticamente.',
    value: 'Ideal para atender mais rápido sem perder o toque humano.',
    minPlan: 'essencial',
  },
  quotePdf: {
    title: 'PDF profissional disponível no Profissional',
    description: 'Gere um orçamento em PDF com apresentação mais profissional, itens detalhados e identidade básica da sua empresa.',
    value: 'Ajuda o cliente a perceber mais valor na proposta antes de aprovar.',
    minPlan: 'profissional',
  },
  pdfBasicCustomization: {
    title: 'Identidade básica do PDF disponível no Profissional',
    description: 'Personalize título, subtítulo, cor principal e mensagem final do PDF sem complicar a configuração.',
    value: 'Dá aparência de empresa organizada mesmo em orçamentos simples.',
    minPlan: 'profissional',
  },
  pdfAdvancedCustomization: {
    title: 'PDF avançado chega no Premium',
    description: 'A personalização completa do PDF está preparada para o lançamento Premium, com blocos avançados e variáveis mais profundas.',
    value: 'Para quem quer escalar a apresentação comercial com identidade completa.',
    minPlan: 'premium',
  },
  quoteDiscount: {
    title: 'Cupom e negociação disponíveis no Profissional',
    description: 'Use desconto, margem interna e ajuste comercial sem perder leitura de lucro e custo real.',
    value: 'Negocie melhor sem vender no escuro.',
    minPlan: 'profissional',
  },
  quoteMargin: {
    title: 'Margem interna disponível no Profissional',
    description: 'Defina margem de negociação e acompanhe como cada ajuste muda o lucro do orçamento.',
    value: 'Ajuda a proteger sua margem nas conversas com o cliente.',
    minPlan: 'profissional',
  },
  advancedInsights: {
    title: 'Insights comerciais disponíveis no Profissional',
    description: 'Veja margem, ticket médio, status financeiro, campanhas e alertas que ajudam na tomada de decisão.',
    value: 'Transforme orçamento em leitura de negócio.',
    minPlan: 'profissional',
  },
  advancedHistory: {
    title: 'Histórico comercial ampliado disponível no Profissional',
    description: 'Acompanhe melhor clientes, campanhas e evolução dos orçamentos para vender com mais previsibilidade.',
    value: 'Quanto mais histórico, melhor a leitura da operação.',
    minPlan: 'profissional',
  },
};

export function getUpgradeTrigger(featureKey = '') {
  return UPGRADE_TRIGGERS[featureKey] || null;
}

export const RESOURCE_LABELS = {
  materials: 'materiais no estoque',
  presets: 'produtos cadastrados',
  quotes: 'orçamentos salvos',
  customers: 'clientes cadastrados',
  orders: 'pedidos cadastrados',
};

export function normalizePlanKey(planKey = 'free') {
  const key = String(planKey || 'free').trim().toLowerCase();
  return LEGACY_PLAN_ALIASES[key] || key;
}

export function getPlan(planKey = 'free') {
  const key = normalizePlanKey(planKey);
  return PLANS[key] || PLANS.free;
}

export function getPlanModules(planKey = 'free') {
  return getPlan(planKey).modules || {};
}

export function getPlanLimits(planKey = 'free') {
  return getPlan(planKey).limits || {};
}

export function getPlanLevel(planKey = 'free') {
  const key = normalizePlanKey(planKey);
  const index = PLAN_ORDER.indexOf(key);
  return index === -1 ? 0 : index;
}

export function getNextPlan(planKey = 'free') {
  const index = getPlanLevel(planKey);
  const nextKey = PLAN_ORDER[Math.min(index + 1, PLAN_ORDER.length - 1)];
  return getPlan(nextKey);
}

export function getPlansList() {
  return PLAN_ORDER.map((key) => PLANS[key]).filter(Boolean);
}

export function getResourceLabel(type = '') {
  return RESOURCE_LABELS[type] || type || 'recurso';
}

export function getResourceLimit(planKey, type) {
  const limits = getPlanLimits(planKey);
  const limit = limits?.[type];
  return Number.isFinite(Number(limit)) ? Number(limit) : Infinity;
}

export function isLimitReached(planKey, type, currentValue) {
  const limit = getResourceLimit(planKey, type);
  if (!Number.isFinite(limit)) return false;
  return Number(currentValue || 0) >= limit;
}
