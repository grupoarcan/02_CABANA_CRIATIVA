const defaultProductPresets = [
  {
    id: 'preset_milk',
    nome: 'Caixa Milk',
    productName: 'Caixa Milk',
    batchSize: 1,
    timeHours: 0,
    timeMinutes: 30,
    printAreaPercent: 100,
    recipeItems: [],
    createdAt: new Date().toISOString(),
    manualAdjustment: normalizeManualAdjustment(document.getElementById('quote-manual-adjustment')?.value || 0),
      manualAdjustmentVisible: document.getElementById('quote-manual-adjustment-visible')?.value === 'visible',
      manualAdjustmentNote: document.getElementById('quote-manual-adjustment-note')?.value || '',
      updatedAt: new Date().toISOString(),
  },
  {
    id: 'preset_piramide',
    nome: 'Caixa Pirâmide',
    productName: 'Caixa Pirâmide',
    batchSize: 1,
    timeHours: 0,
    timeMinutes: 28,
    printAreaPercent: 100,
    recipeItems: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'preset_canudo',
    nome: 'Caixa Canudo',
    productName: 'Caixa Canudo',
    batchSize: 1,
    timeHours: 0,
    timeMinutes: 22,
    printAreaPercent: 100,
    recipeItems: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'preset_lanchinho',
    nome: 'Caixa Lanchinho',
    productName: 'Caixa Lanchinho',
    batchSize: 1,
    timeHours: 0,
    timeMinutes: 35,
    printAreaPercent: 100,
    recipeItems: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const initialState = {
  user: {
    id: null,
    name: '',
    salon: 'Cabana Criativa',
    email: null,
    plan: 'free',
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
    },
  },

  stock: [],
  fixedCosts: [],
  equipment: [],
  team: [],
  customers: [],
  quotes: [],
  orders: [],
  productPresets: defaultProductPresets,
  draftQuoteItems: [],

  config: {
    profile: 'principal',
    workingDays: [1, 2, 3, 4, 5],
    hoursPerDay: 8,
    wasteFactor: 1.1,
    profitTarget: 50,
    pricingMode: 'basic',
    currency: 'BRL',
    locale: 'pt-BR',
  },

  ui: {
    currentView: 'dash',
    editingId: null,
    editingScope: null,
    loading: false,
  },

  lastCalc: null,
};



// FASE N.1 — Ajuste manual do orçamento
function normalizeManualAdjustment(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function getQuoteFinalTotal(baseTotal, quote = {}) {
  return Number(baseTotal || 0) + normalizeManualAdjustment(quote.manualAdjustment);
}

function getManualAdjustmentDisplay(quote = {}) {
  const value = normalizeManualAdjustment(quote.manualAdjustment);
  if (!value || !quote.manualAdjustmentVisible) return '';
  return `Outros custos: ${value >= 0 ? '+' : '-'}R$ ${Math.abs(value).toFixed(2)}`;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function stampForCreate(entity = {}) {
  const now = new Date().toISOString();
  return {
    ...entity,
    createdAt: entity.createdAt || now,
    updatedAt: now,
  };
}

function stampForUpdate(current = {}, patch = {}) {
  const now = new Date().toISOString();
  return {
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt || now,
    updatedAt: now,
  };
}

const state = deepClone(initialState);

function replaceArrayItem(array, id, patch) {
  const index = array.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const next = stampForUpdate(array[index], patch);
  array[index] = next;
  return next;
}

function removeArrayItem(array, id) {
  const index = array.findIndex((item) => item.id === id);
  if (index === -1) return false;
  array.splice(index, 1);
  return true;
}

export const Store = {
  state,

  getState() {
    return state;
  },

  reset() {
    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, deepClone(initialState));
    return state;
  },

  hydrate(payload = {}) {
    const next = deepClone(initialState);

    Object.assign(next, payload);

    next.user = {
      ...deepClone(initialState.user),
      ...(payload.user || {}),
      modules: {
        ...deepClone(initialState.user.modules),
        ...(payload.user?.modules || {}),
      },
    };

    next.config = {
      ...deepClone(initialState.config),
      ...(payload.config || {}),
    };

    next.ui = {
      ...deepClone(initialState.ui),
      ...(payload.ui || {}),
    };

    next.stock = Array.isArray(payload.stock) ? payload.stock : deepClone(initialState.stock);
    next.fixedCosts = Array.isArray(payload.fixedCosts) ? payload.fixedCosts : deepClone(initialState.fixedCosts);
    next.equipment = Array.isArray(payload.equipment) ? payload.equipment : deepClone(initialState.equipment);
    next.team = Array.isArray(payload.team) ? payload.team : deepClone(initialState.team);
    next.customers = Array.isArray(payload.customers) ? payload.customers : deepClone(initialState.customers);
    next.quotes = Array.isArray(payload.quotes) ? payload.quotes : deepClone(initialState.quotes);
    next.orders = Array.isArray(payload.orders) ? payload.orders : deepClone(initialState.orders);
    next.draftQuoteItems = Array.isArray(payload.draftQuoteItems) ? payload.draftQuoteItems : deepClone(initialState.draftQuoteItems);
    next.productPresets =
      Array.isArray(payload.productPresets) && payload.productPresets.length
        ? payload.productPresets
        : deepClone(initialState.productPresets);

    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, next);

    return state;
  },

  getUser() {
    return state.user;
  },

  updateUser(patch = {}) {
    state.user = {
      ...state.user,
      ...patch,
      modules: {
        ...state.user.modules,
        ...(patch.modules || {}),
      },
    };
    return state.user;
  },

  setPlan(plan, modules = null) {
    state.user.plan = plan;
    if (modules && typeof modules === 'object') {
      state.user.modules = {
        ...state.user.modules,
        ...modules,
      };
    }
    return state.user;
  },

  isModuleEnabled(key) {
    return Boolean(state.user?.modules?.[key]);
  },

  getConfig() {
    return state.config;
  },

  updateConfig(patch = {}) {
    state.config = {
      ...state.config,
      ...patch,
    };
    return state.config;
  },

  getUI() {
    return state.ui;
  },

  setCurrentView(view) {
    state.ui.currentView = view;
    return state.ui.currentView;
  },

  setLoading(value) {
    state.ui.loading = Boolean(value);
    return state.ui.loading;
  },

  setEditing(id = null, scope = null) {
    state.ui.editingId = id;
    state.ui.editingScope = scope;
    return state.ui;
  },

  clearEditing() {
    state.ui.editingId = null;
    state.ui.editingScope = null;
    return state.ui;
  },

  setLastCalc(payload) {
    state.lastCalc = payload;
    return state.lastCalc;
  },

  clearLastCalc() {
    state.lastCalc = null;
    return state.lastCalc;
  },

  listStock() {
    return state.stock;
  },

  getStockById(id) {
    return state.stock.find((item) => item.id === id) || null;
  },

  addStock(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('stk'),
      nome: payload.nome || '',
      tipo: payload.tipo || 'papel',
      categoria: payload.categoria || '',
      custoTotal: Number(payload.custoTotal) || 0,
      qtd: Number(payload.qtd) || 0,
      unid: payload.unid || 'unidades',
      unit: Number(payload.unit) || 0,
      gramatura: payload.gramatura || '',
      peso: payload.peso || '',
      acabamento: payload.acabamento || '',
      cor: payload.cor || '',
      fornecedor: payload.fornecedor || '',
      consumoPorArea: Number(payload.consumoPorArea) || 0,
      observacoes: payload.observacoes || '',
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.stock.push(item);
    return item;
  },

  updateStock(id, patch = {}) {
    return replaceArrayItem(state.stock, id, {
      ...patch,
      tipo: patch.tipo !== undefined ? patch.tipo : undefined,
      categoria: patch.categoria !== undefined ? patch.categoria : undefined,
      custoTotal: patch.custoTotal !== undefined ? Number(patch.custoTotal) || 0 : undefined,
      qtd: patch.qtd !== undefined ? Number(patch.qtd) || 0 : undefined,
      unit: patch.unit !== undefined ? Number(patch.unit) || 0 : undefined,
      gramatura: patch.gramatura !== undefined ? patch.gramatura : undefined,
      peso: patch.peso !== undefined ? patch.peso : undefined,
      acabamento: patch.acabamento !== undefined ? patch.acabamento : undefined,
      cor: patch.cor !== undefined ? patch.cor : undefined,
      fornecedor: patch.fornecedor !== undefined ? patch.fornecedor : undefined,
      consumoPorArea: patch.consumoPorArea !== undefined ? Number(patch.consumoPorArea) || 0 : undefined,
      observacoes: patch.observacoes !== undefined ? patch.observacoes : undefined,
    });
  },

  removeStock(id) {
    return removeArrayItem(state.stock, id);
  },

  listFixedCosts() {
    return state.fixedCosts;
  },

  addFixedCost(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('fix'),
      nome: payload.nome || '',
      valor: Number(payload.valor) || 0,
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.fixedCosts.push(item);
    return item;
  },

  updateFixedCost(id, patch = {}) {
    return replaceArrayItem(state.fixedCosts, id, {
      ...patch,
      valor: patch.valor !== undefined ? Number(patch.valor) || 0 : undefined,
    });
  },

  removeFixedCost(id) {
    return removeArrayItem(state.fixedCosts, id);
  },

  listEquipment() {
    return state.equipment;
  },

  addEquipment(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('eqp'),
      nome: payload.nome || '',
      valor: Number(payload.valor) || 0,
      vidaUtilMeses: Number(payload.vidaUtilMeses) || 1,
      categoria: payload.categoria || '',
      observacoes: payload.observacoes || '',
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.equipment.push(item);
    return item;
  },

  updateEquipment(id, patch = {}) {
    return replaceArrayItem(state.equipment, id, {
      ...patch,
      valor: patch.valor !== undefined ? Number(patch.valor) || 0 : undefined,
      vidaUtilMeses: patch.vidaUtilMeses !== undefined ? Number(patch.vidaUtilMeses) || 1 : undefined,
      categoria: patch.categoria !== undefined ? patch.categoria : undefined,
      observacoes: patch.observacoes !== undefined ? patch.observacoes : undefined,
    });
  },

  removeEquipment(id) {
    return removeArrayItem(state.equipment, id);
  },

  listTeam() {
    return state.team;
  },

  addTeamMember(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('team'),
      nome: payload.nome || '',
      valor: Number(payload.valor) || 0,
      tipo: payload.tipo || 'mensal',
      periodicidade: payload.periodicidade || '',
      observacoes: payload.observacoes || '',
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.team.push(item);
    return item;
  },

  updateTeamMember(id, patch = {}) {
    return replaceArrayItem(state.team, id, {
      ...patch,
      valor: patch.valor !== undefined ? Number(patch.valor) || 0 : undefined,
      tipo: patch.tipo !== undefined ? patch.tipo : undefined,
      periodicidade: patch.periodicidade !== undefined ? patch.periodicidade : undefined,
      observacoes: patch.observacoes !== undefined ? patch.observacoes : undefined,
    });
  },

  removeTeamMember(id) {
    return removeArrayItem(state.team, id);
  },

  listCustomers() {
    return state.customers;
  },

  addCustomer(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('cus'),
      nome: payload.nome || '',
      telefone: payload.telefone || '',
      email: payload.email || '',
      observacoes: payload.observacoes || '',
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.customers.push(item);
    return item;
  },

  updateCustomer(id, patch = {}) {
    return replaceArrayItem(state.customers, id, patch);
  },

  removeCustomer(id) {
    return removeArrayItem(state.customers, id);
  },

  listQuotes() {
    return state.quotes;
  },

  addQuote(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('qte'),
      customerId: payload.customerId || null,
      customerName: payload.customerName || '',
      customerPhone: payload.customerPhone || payload.phone || payload.whatsapp || payload.customerWhatsapp || '',
      phone: payload.phone || payload.customerPhone || payload.whatsapp || payload.customerWhatsapp || '',
      whatsapp: payload.whatsapp || payload.customerPhone || payload.phone || payload.customerWhatsapp || '',
      customerWhatsapp: payload.customerWhatsapp || payload.customerPhone || payload.phone || payload.whatsapp || '',
      customerEmail: payload.customerEmail || '',
      productName: payload.productName || 'Personalizado Premium',
      quoteText: payload.quoteText || '',
      finalPrice: Number(payload.finalPrice) || 0,
      unit: Number(payload.unit) || 0,
      batch: Number(payload.batch) || 1,
      basePrice: Number(payload.basePrice) || 0,
      priceBeforeDiscount: Number(payload.priceBeforeDiscount) || 0,
      discountCode: payload.discountCode || '',
      discountPercent: Number(payload.discountPercent) || 0,
      discountValue: Number(payload.discountValue) || 0,
      marginPercent: Number(payload.marginPercent) || 0,
      desiredPrice: Number(payload.desiredPrice) || 0,
      manualAdjustment: Number(payload.manualAdjustment) || 0,
      manualAdjustmentVisible: Boolean(payload.manualAdjustmentVisible),
      manualAdjustmentNote: payload.manualAdjustmentNote || '',
      financialSnapshot: payload.financialSnapshot || null,
      items: Array.isArray(payload.items) ? payload.items : [],
      includeList: Array.isArray(payload.includeList) ? payload.includeList : [],
      deadlineText: payload.deadlineText || 'A combinar conforme agenda.',
      notes: payload.notes || '',
      recipeItems: Array.isArray(payload.recipeItems) ? payload.recipeItems : [],
      laborCost: Number(payload.laborCost) || 0,
      operationalCost: Number(payload.operationalCost) || 0,
      totalMatCost: Number(payload.totalMatCost) || 0,
      profitValue: Number(payload.profitValue) || 0,
      status: payload.status || 'draft',
      communicationPending: Boolean(payload.communicationPending),
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.quotes.push(item);
    return item;
  },

  updateQuote(id, patch = {}) {
    return replaceArrayItem(state.quotes, id, patch);
  },

  removeQuote(id) {
    return removeArrayItem(state.quotes, id);
  },

  listOrders() {
    return state.orders;
  },

  addOrder(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('ord'),
      customerId: payload.customerId || null,
      quoteId: payload.quoteId || null,
      status: payload.status || 'open',
      total: Number(payload.total) || 0,
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.orders.push(item);
    return item;
  },

  updateOrder(id, patch = {}) {
    return replaceArrayItem(state.orders, id, patch);
  },

  removeOrder(id) {
    return removeArrayItem(state.orders, id);
  },

  listProductPresets() {
    return state.productPresets;
  },

  getProductPresetById(id) {
    return state.productPresets.find((item) => item.id === id) || null;
  },

  addProductPreset(payload = {}) {
    const item = stampForCreate({
      id: payload.id || createId('preset'),
      nome: payload.nome || 'Novo preset',
      productName: payload.productName || payload.nome || 'Produto',
      categoria: payload.categoria || payload.category || payload.tipo || 'Sem categoria',
      category: payload.category || payload.categoria || payload.tipo || 'Sem categoria',
      tipo: payload.tipo || payload.categoria || payload.category || 'Sem categoria',
      batchSize: Number(payload.batchSize) || 1,
      timeHours: Number(payload.timeHours) || 0,
      timeMinutes: Number(payload.timeMinutes) || 0,
      printAreaPercent: Number(payload.printAreaPercent) || 100,
      recipeItems: Array.isArray(payload.recipeItems) ? payload.recipeItems : [],
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.productPresets.push(item);
    return item;
  },

  updateProductPreset(id, patch = {}) {
    return replaceArrayItem(state.productPresets, id, {
      ...patch,
      batchSize: patch.batchSize !== undefined ? Number(patch.batchSize) || 1 : undefined,
      timeHours: patch.timeHours !== undefined ? Number(patch.timeHours) || 0 : undefined,
      timeMinutes: patch.timeMinutes !== undefined ? Number(patch.timeMinutes) || 0 : undefined,
      printAreaPercent: patch.printAreaPercent !== undefined ? Number(patch.printAreaPercent) || 100 : undefined,
      recipeItems: patch.recipeItems !== undefined ? patch.recipeItems : undefined,
    });
  },

  removeProductPreset(id) {
    return removeArrayItem(state.productPresets, id);
  },

  listDraftQuoteItems() {
    if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];
    return state.draftQuoteItems;
  },

  addDraftQuoteItem(payload = {}) {
    if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];

    const item = stampForCreate({
      id: payload.id || createId('qitem'),
      productName: payload.productName || 'Produto',
      quantity: Number(payload.quantity) || 1,
      unitPrice: Number(payload.unitPrice) || 0,
      totalPrice: Number(payload.totalPrice) || 0,
      unitCost: Number(payload.unitCost) || 0,
      totalCost: Number(payload.totalCost) || 0,
      profitValue: Number(payload.profitValue) || 0,
      timeMinutes: Number(payload.timeMinutes) || 0,
      recipeItems: Array.isArray(payload.recipeItems) ? payload.recipeItems : [],
      breakdown: payload.breakdown || null,
      createdAt: payload.createdAt || null,
      updatedAt: null,
    });

    state.draftQuoteItems.push(item);
    return item;
  },

  updateDraftQuoteItem(id, patch = {}) {
    if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];
    return replaceArrayItem(state.draftQuoteItems, id, patch);
  },

  duplicateDraftQuoteItem(id) {
    if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];

    const item = state.draftQuoteItems.find((entry) => entry.id === id);
    if (!item) return null;

    return this.addDraftQuoteItem({
      ...deepClone(item),
      id: undefined,
      productName: `${item.productName} (cópia)`,
    });
  },

  removeDraftQuoteItem(id) {
    if (!Array.isArray(state.draftQuoteItems)) state.draftQuoteItems = [];
    return removeArrayItem(state.draftQuoteItems, id);
  },

  clearDraftQuoteItems() {
    state.draftQuoteItems = [];
    return state.draftQuoteItems;
  },
};

export { initialState, createId, deepClone };

// O total final do orçamento agora pode considerar quote.manualAdjustment.
// Compatível com PDF/WhatsApp sem alterar a lógica principal.
