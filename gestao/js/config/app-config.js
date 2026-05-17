export const APP_CONFIG = {
  appName: 'Cabana Gestão',
  appVersion: '2.6.0-G1',
  companyName: 'Cabana Criativa',
  supportName: 'Cabana Criativa',
  currency: 'BRL',
  locale: 'pt-BR',

  views: {
    dash: {
      key: 'dash',
      title: 'Cockpit Comercial',
      subtitle: 'visão geral da operação',
      featureKey: 'dashboard',
    },
    stock: {
      key: 'stock',
      title: 'Materiais & Estoque',
      subtitle: 'insumos, custos e organização',
      featureKey: 'stock',
    },
    company: {
      key: 'company',
      title: 'Empresa & Jornada',
      subtitle: 'custos fixos, equipe e operação',
      featureKey: 'company',
    },
    calc: {
      key: 'calc',
      title: 'Precificação Inteligente',
      subtitle: 'custo, margem e preço final',
      featureKey: 'calc',
    },
    quotes: {
      key: 'quotes',
      title: 'Orçamentos & Vendas',
      subtitle: 'PDF, WhatsApp e status do pedido',
      featureKey: 'quotes',
    },
    premium: {
      key: 'premium',
      title: 'Versão Premium',
      subtitle: 'Expanda sua operação',
      featureKey: 'premium',
    },
  },

  defaultView: 'dash',

  businessProfiles: {
    hobby: {
      key: 'hobby',
      label: 'Hobby',
      description: '2h/dia - Sáb/Dom',
      workingDays: [0, 6],
      hoursPerDay: 2,
    },
    renda: {
      key: 'renda',
      label: 'Renda Extra',
      description: '4h/dia - Seg a Sáb',
      workingDays: [1, 2, 3, 4, 5, 6],
      hoursPerDay: 4,
    },
    principal: {
      key: 'principal',
      label: 'Negócio Principal',
      description: '8h/dia - Seg a Sáb',
      workingDays: [1, 2, 3, 4, 5, 6],
      hoursPerDay: 8,
    },
  },

  defaultQuote: {
    productName: 'Personalizado Premium',
    deadlineText: 'A combinar conforme agenda.',
    includeList: [
      'Materiais premium de alta qualidade',
      'Design exclusivo sob medida',
      'Acabamento manual dedicado',
      'Atendimento focado em cada detalhe',
    ],
  },

  premiumCallouts: {
    title: 'Desbloqueie recursos avançados',
    description:
      'Libere histórico, pedidos, clientes, relatórios e outros módulos para profissionalizar sua gestão.',
    ctaLabel: 'Liberar versão premium',
  },

  export: {
    backupFileName: 'cabana-gestao-backup.json',
    pdfPrefix: 'orcamento-cabana',
  },
};