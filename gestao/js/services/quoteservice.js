import { formatCurrency, formatDate } from '../ui/formatters.js';

const DEFAULT_INCLUDE_LIST = [
  'Materiais premium de alta qualidade',
  'Design exclusivo sob medida',
  'Acabamento manual dedicado',
  'Atendimento focado em cada detalhe',
];

let customQuoteStatuses = null;
let customQuoteTemplates = null;

const CORE_STATUS_DEFINITIONS = [
  {
    value: 'approved',
    label: 'Autorizado',
    title: 'Autorizado',
    text: 'Cliente autorizou, mas ainda não pagou a entrada/integral.',
    button: 'Orientar pagamento',
    analyticsGroup: 'approved',
    paymentPercent: 0,
    countsAsRevenue: false,
    countsAsReceived: false,
    countsAsCompleted: false,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: true,
    alertLevel: 'attention',
    color: '#805ad5',
    message: '{{saudacao}} Orçamento *{{titulo}}* autorizado com sucesso. Para iniciarmos a produção com segurança, você pode enviar 50% de sinal ou realizar o pagamento integral. Assim que identificarmos o pagamento, confirmamos o início da produção. Total do pedido: {{total}}.'
  },
  {
    value: 'paid_50',
    label: 'Pago 50%',
    title: 'Pago 50%',
    text: 'Entrada recebida. Falta o pagamento do restante.',
    button: 'Confirmar entrada',
    analyticsGroup: 'partial_paid',
    paymentPercent: 50,
    countsAsRevenue: true,
    countsAsReceived: true,
    countsAsCompleted: false,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: true,
    alertLevel: 'partial',
    color: '#d69e2e',
    message: '{{saudacao}} Confirmamos o recebimento de 50% do pedido *{{titulo}}*. Com esse sinal, seguimos para iniciar a produção conforme combinado. Observação importante: em caso de desistência após o início da produção, parte ou todo o valor do sinal poderá ser usado para cobrir insumos, personalização e custos iniciais já realizados. Total do pedido: {{total}}.'
  },
  {
    value: 'paid_100',
    label: 'Pago 100%',
    title: 'Pago 100%',
    text: 'Pagamento integral recebido.',
    button: 'Confirmar pagamento total',
    analyticsGroup: 'paid',
    paymentPercent: 100,
    countsAsRevenue: true,
    countsAsReceived: true,
    countsAsCompleted: false,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: false,
    alertLevel: 'none',
    color: '#d69e2e',
    message: '{{saudacao}} Confirmamos o pagamento integral do pedido *{{titulo}}*. Obrigado pela confiança! A produção seguirá conforme combinado e avisaremos assim que houver atualização. Total confirmado: {{total}}.'
  },
  {
    value: 'produced_unpaid',
    label: 'Produzido Não Pago',
    title: 'Produzido Não Pago',
    text: 'Pedido pronto, mas ainda aguardando pagamento integral.',
    button: 'Avisar pendência de pagamento',
    analyticsGroup: 'produced_unpaid',
    paymentPercent: 0,
    countsAsRevenue: false,
    countsAsReceived: false,
    countsAsCompleted: false,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: true,
    alertLevel: 'strong',
    color: '#c05621',
    message: '{{saudacao}} Seu pedido *{{titulo}}* já está pronto. Para liberar retirada, entrega ou envio, ainda precisamos confirmar o pagamento restante/integral. Assim que o pagamento for identificado, combinamos a melhor forma de resgate. Total do pedido: {{total}}.'
  },
  {
    value: 'produced_paid',
    label: 'Produzido Pago',
    title: 'Produzido Pago',
    text: 'Pedido pronto e pago, faltando alinhar retirada/entrega.',
    button: 'Avisar pedido pronto',
    analyticsGroup: 'produced_paid',
    paymentPercent: 100,
    countsAsRevenue: true,
    countsAsReceived: true,
    countsAsCompleted: false,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: false,
    alertLevel: 'none',
    color: '#38a169',
    message: '{{saudacao}} Seu pedido *{{titulo}}* está pronto e com pagamento confirmado. Agora só falta alinharmos a melhor forma de retirada, entrega ou envio. Fale conosco para combinarmos os detalhes.'
  },
  {
    value: 'completed',
    label: 'Concluído',
    title: 'Concluído',
    text: 'Pedido finalizado/entregue.',
    button: 'Agradecer cliente',
    analyticsGroup: 'completed',
    paymentPercent: 100,
    countsAsRevenue: true,
    countsAsReceived: true,
    countsAsCompleted: true,
    countsAsLost: false,
    countsAsOpen: false,
    internalAlert: false,
    alertLevel: 'none',
    color: 'var(--brand-green)',
    message: '{{saudacao}} Pedido *{{titulo}}* concluído com sucesso. Muito obrigado pela confiança no nosso trabalho! Será um prazer atender você novamente. Conheça outros trabalhos e novidades em {{linkCatalogo}}.'
  },
];

function ensureCoreQuoteStatuses(statuses = []) {
  const list = Array.isArray(statuses) ? statuses.filter(Boolean) : [];
  const byValue = new Set(list.map((item) => item?.value).filter(Boolean));
  CORE_STATUS_DEFINITIONS.forEach((status) => {
    if (!byValue.has(status.value)) list.push({ ...status });
  });
  return list;
}

const STATUS_LABELS = {
  created: 'Criado',
  sent: 'Enviado',
  approved: 'Autorizado',
  not_approved: 'Não autorizado',
  cancelled: 'Cancelado',
  paid_50: 'Pago 50%',
  paid_100: 'Pago 100%',
  produced_unpaid: 'Produzido Não Pago',
  produced_paid: 'Produzido Pago',
  completed: 'Concluído',
};

function normalizeLines(value = '') {
  return String(value || '').split('\n').map((line) => line.trim()).filter(Boolean);
}

function normalizeStatusText(value = '') {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function inferStatusAnalytics(status = {}) {
  const value = normalizeStatusText(status.value || '');
  const label = normalizeStatusText(`${status.label || ''} ${status.title || ''} ${status.text || ''}`);
  const rawGroup = normalizeStatusText(status.analyticsGroup || status.group || status.kind || '');
  const joined = `${value} ${label} ${rawGroup}`;

  let group = rawGroup || 'open';
  if (/produzido[_\s-]*nao[_\s-]*pago|produced[_\s-]*unpaid/.test(joined)) group = 'produced_unpaid';
  else if (/produzido[_\s-]*pago|produced[_\s-]*paid/.test(joined)) group = 'produced_paid';
  else if (/pago[_\s-]*50|50%|entrada|sinal|partial|parcial/.test(joined)) group = 'partial_paid';
  else if (/pago[_\s-]*100|100%|quit|integral|paid/.test(joined)) group = 'paid';
  else if (/conclu|finaliz|entreg|completed/.test(joined)) group = 'completed';
  else if (/cancel|recus|nao[_\s-]*autor|nao autor|perdid|lost/.test(joined)) group = 'lost';
  else if (/aprova|autor|approved/.test(joined)) group = 'approved';
  else if (/envi|sent|proposta enviada/.test(joined)) group = 'sent';
  else if (/criad|recebid|novo|created|rascunho/.test(joined)) group = 'open';

  let paymentPercent = Number(status.paymentPercent);
  if (!Number.isFinite(paymentPercent)) {
    if (value === 'paid_50' || group === 'partial_paid') paymentPercent = 50;
    else if (['paid_100', 'produced_paid', 'completed'].includes(value) || ['paid', 'produced_paid', 'completed'].includes(group)) paymentPercent = 100;
    else paymentPercent = 0;
  }
  paymentPercent = Math.max(0, Math.min(100, paymentPercent));

  const countsAsRevenue = status.countsAsRevenue ?? paymentPercent > 0;
  const countsAsReceived = status.countsAsReceived ?? paymentPercent > 0;
  const countsAsCompleted = status.countsAsCompleted ?? (group === 'completed' || value === 'completed');
  const countsAsLost = status.countsAsLost ?? group === 'lost';
  const countsAsOpen = status.countsAsOpen ?? ['open', 'sent'].includes(group);
  const internalAlert = status.internalAlert ?? ['approved', 'partial_paid', 'produced_unpaid'].includes(group);
  const alertLevel = status.alertLevel || (group === 'produced_unpaid' ? 'strong' : group === 'partial_paid' ? 'partial' : group === 'approved' ? 'attention' : 'none');

  return { group, countsAsRevenue, countsAsReceived, countsAsCompleted, countsAsLost, countsAsOpen, paymentPercent, internalAlert, alertLevel };
}
export function getQuoteStatusAnalytics(statusValue = 'created') {
  const option = getQuoteStatusOptions().find((item) => item.value === statusValue) || { value: statusValue, label: STATUS_LABELS[statusValue] || statusValue };
  return inferStatusAnalytics(option);
}

export function getQuoteStatusMeta(statusValue = 'created') {
  const option = getQuoteStatusOptions().find((item) => item.value === statusValue) || { value: statusValue, label: STATUS_LABELS[statusValue] || statusValue };
  const analytics = inferStatusAnalytics(option);
  const colorByGroup = {
    open: 'var(--brand-primary)',
    sent: '#3182ce',
    approved: '#805ad5',
    paid: '#d69e2e',
    partial_paid: '#d69e2e',
    produced_unpaid: '#c05621',
    produced_paid: '#38a169',
    completed: 'var(--brand-green)',
    lost: '#c05621',
  };
  return {
    label: option.label || option.title || statusValue,
    color: option.color || colorByGroup[analytics.group] || '#999',
    text: option.text || option.title || '',
    ...analytics,
  };
}

export function getQuoteStatusMetaMap() {
  return getQuoteStatusOptions().reduce((acc, status) => {
    acc[status.value] = getQuoteStatusMeta(status.value);
    return acc;
  }, {});
}


export function setQuoteStatusSettings(settings = {}) {
  const statuses = Array.isArray(settings.statuses) ? settings.statuses : [];
  customQuoteStatuses = statuses.length ? statuses : null;
  customQuoteTemplates = settings.templates && typeof settings.templates === 'object' ? settings.templates : null;
}

export function getQuoteStatusOptions() {
  if (Array.isArray(customQuoteStatuses) && customQuoteStatuses.length) {
    return ensureCoreQuoteStatuses(customQuoteStatuses).map((status) => ({
      value: status.value,
      label: status.label || status.value,
      title: status.title || status.label || status.value,
      text: status.text || '',
      button: status.button || 'Enviar mensagem',
      message: status.message || '',
      analyticsGroup: status.analyticsGroup || status.group || '',
      countsAsRevenue: status.countsAsRevenue,
      countsAsReceived: status.countsAsReceived,
      countsAsCompleted: status.countsAsCompleted,
      countsAsLost: status.countsAsLost,
      countsAsOpen: status.countsAsOpen,
      paymentPercent: status.paymentPercent,
      internalAlert: status.internalAlert,
      alertLevel: status.alertLevel || '',
      color: status.color || '',
    }));
  }
  return ensureCoreQuoteStatuses(Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })));
}

function getCustomQuoteStatus(status = 'created') {
  if (!Array.isArray(customQuoteStatuses)) return null;
  return customQuoteStatuses.find((item) => item.value === status) || null;
}

function applyStatusTemplate(template = '', { greeting = 'Olá!', customerName = '', productName = 'seu pedido', siteUrl = '', status = 'created', quote = {} } = {}) {
  const safeQuote = quote && typeof quote === 'object' ? quote : {};
  const statusLabel = getQuoteStatusLabel(status || safeQuote.status || 'created');
  const replacements = {
    saudacao: customerName ? `Olá, ${customerName}!` : greeting,
    cliente: customerName || safeQuote.customerName || 'cliente',
    produto: productName || safeQuote.productName || 'seu pedido',
    titulo: safeQuote.productName || productName || 'seu pedido',
    status: statusLabel,
    total: formatCurrency(Number(safeQuote.finalPrice || 0)),
    prazo: safeQuote.deadlineText || 'A combinar conforme agenda.',
    campanha: safeQuote.campaignName || safeQuote.campaign || safeQuote.category || 'Sem campanha',
    whatsapp: safeQuote.customerPhone || safeQuote.whatsapp || safeQuote.customerWhatsapp || '',
    email: safeQuote.customerEmail || '',
    itens: buildItemsText(safeQuote.items || []),
    site: siteUrl || '',
    linkCatalogo: siteUrl || '',
  };

  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{\s*([a-zA-Z0-9_]+)\s*\}/g, (match, keyA, keyB) => {
    const key = keyA || keyB;
    return Object.prototype.hasOwnProperty.call(replacements, key) ? replacements[key] : match;
  });
}

function getQuoteTemplates() {
  return customQuoteTemplates && typeof customQuoteTemplates === 'object' ? customQuoteTemplates : {};
}

function applyQuoteTemplate(template = '', replacements = {}) {
  return String(template || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(replacements, key) ? replacements[key] : match
  ));
}

export function getQuoteStatusLabel(status = 'created') {
  const custom = getCustomQuoteStatus(status);
  return custom?.label || STATUS_LABELS[status] || 'Criado';
}

function normalizeQuoteItem(item = {}) {
  const source = item && typeof item === 'object' ? item : {};
  const quantity = Number(source.quantity ?? source.qty ?? source.batch ?? source.amount ?? 0) || 0;
  const rawTotal = source.totalPrice ?? source.total ?? source.subtotal ?? source.finalPrice ?? source.priceTotal;
  const rawUnit = source.unitPrice ?? source.unit ?? source.price ?? source.priceUnit;
  const totalPrice = Number(rawTotal ?? 0) || 0;
  const unitPrice = Number(rawUnit ?? (quantity > 0 ? totalPrice / quantity : 0)) || 0;
  const normalizedTotalPrice = totalPrice || (quantity * unitPrice);
  const totalCost = Number(source.totalCost ?? source.costTotal ?? source.cost ?? 0) || 0;
  const profitValue = Number(source.profitValue ?? source.profit ?? Math.max(normalizedTotalPrice - totalCost, 0)) || 0;
  const productName = String(
    source.productName ??
    source.name ??
    source.title ??
    source.description ??
    source.label ??
    'Produto'
  ).trim() || 'Produto';

  const baseUnitPrice = Number(source.baseUnitPrice ?? source.calculatedUnitPrice ?? source.originalUnitPrice ?? source.breakdown?.unitPrice ?? source.breakdown?.finalPrice ?? unitPrice) || unitPrice;
  const manualPriceAdjustment = Number(source.manualPriceAdjustment ?? ((unitPrice - baseUnitPrice) * quantity)) || 0;
  const manualPriceReasonMode = String(source.manualPriceReasonMode || 'auto');
  const manualPriceReasonLabel = String(source.manualPriceReasonLabel || (manualPriceReasonMode === 'operational' ? 'Custo Operacional' : manualPriceReasonMode === 'discount' ? 'Desconto Aplicado' : manualPriceAdjustment > 0 ? 'Custo Operacional' : manualPriceAdjustment < 0 ? 'Desconto Aplicado' : '')).trim();

  return {
    ...source,
    productName,
    quantity,
    baseUnitPrice,
    calculatedUnitPrice: Number(source.calculatedUnitPrice ?? baseUnitPrice) || baseUnitPrice,
    originalUnitPrice: Number(source.originalUnitPrice ?? baseUnitPrice) || baseUnitPrice,
    unitPrice,
    manualUnitPrice: Number(source.manualUnitPrice ?? unitPrice) || unitPrice,
    totalPrice: normalizedTotalPrice,
    totalCost,
    profitValue,
    manualPriceAdjustment,
    manualPriceReasonMode,
    manualPriceReasonLabel,
    manualPriceVisible: Boolean(source.manualPriceVisible ?? (manualPriceReasonLabel && manualPriceAdjustment)),
  };
}

function normalizeQuoteItems(items = []) {
  if (Array.isArray(items)) {
    return items
      .filter((item) => item && typeof item === 'object')
      .map(normalizeQuoteItem)
      .filter((item) => item.quantity > 0 || item.totalPrice > 0 || item.productName !== 'Produto');
  }

  if (items && typeof items === 'object') {
    return Object.values(items)
      .filter((item) => item && typeof item === 'object')
      .map(normalizeQuoteItem)
      .filter((item) => item.quantity > 0 || item.totalPrice > 0 || item.productName !== 'Produto');
  }

  return [];
}


function parseBrazilianCurrency(value = '') {
  const raw = String(value || '')
    .replace(/R\$\s?/gi, '')
    .replace(/\s/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseItemsFromQuoteText(text = '') {
  const source = String(text || '');
  if (!source.trim()) return [];

  const itemRegex = /(?:^|\n)\s*\d+\.\s+([^\n]+?)\s*\n\s*[•\-]?\s*Quantidade:\s*([\d.,]+)\s*(?:un\.?|unidade\(s\))?\s*\n\s*[•\-]?\s*Unit[aá]rio:\s*(R\$\s?[\d.]+,\d{2}|[\d.]+,\d{2})\s*\n\s*[•\-]?\s*Subtotal:\s*(R\$\s?[\d.]+,\d{2}|[\d.]+,\d{2})/gi;

  const parsed = [];
  let match;
  while ((match = itemRegex.exec(source)) !== null) {
    const productName = String(match[1] || '').trim();
    const quantity = parseBrazilianCurrency(match[2]);
    const unitPrice = parseBrazilianCurrency(match[3]);
    const totalPrice = parseBrazilianCurrency(match[4]);

    if (productName && (quantity > 0 || totalPrice > 0)) {
      parsed.push(normalizeQuoteItem({ productName, quantity, unitPrice, totalPrice }));
    }
  }

  return parsed;
}

function parseItemsFromIncludeList(includeList = []) {
  const lines = Array.isArray(includeList) ? includeList : normalizeLines(includeList);
  const parsed = [];

  lines.forEach((line) => {
    const text = String(line || '').trim();
    const match = text.match(/^([\d.,]+)\s*un\.?\s+de\s+(.+?)\s+[—-]\s+(?:R\$\s?)?([\d.]+,\d{2})\s*un\.?\s+[—-]\s+subtotal\s+(?:R\$\s?)?([\d.]+,\d{2})/i);
    if (!match) return;

    const quantity = parseBrazilianCurrency(match[1]);
    const productName = String(match[2] || '').trim();
    const unitPrice = parseBrazilianCurrency(match[3]);
    const totalPrice = parseBrazilianCurrency(match[4]);

    if (productName && (quantity > 0 || totalPrice > 0)) {
      parsed.push(normalizeQuoteItem({ productName, quantity, unitPrice, totalPrice }));
    }
  });

  return parsed;
}

function resolvePdfItems({ items = [], includeList = [], quoteText = '' } = {}) {
  const directItems = normalizeQuoteItems(items);
  if (directItems.length) return directItems;

  const textItems = parseItemsFromQuoteText(quoteText);
  if (textItems.length) return textItems;

  const includeItems = parseItemsFromIncludeList(includeList);
  if (includeItems.length) return includeItems;

  return [];
}

export function calculateQuoteItemsTotals(items = []) {
  const safeItems = normalizeQuoteItems(items);
  const finalPrice = safeItems.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0);
  const totalCost = safeItems.reduce((sum, item) => sum + Number(item.totalCost || 0), 0);
  const profitValue = safeItems.reduce((sum, item) => sum + Number(item.profitValue || 0), 0);
  const totalQuantity = safeItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const unitPrice = totalQuantity > 0 ? finalPrice / totalQuantity : 0;
  return { finalPrice, totalCost, profitValue, totalQuantity, unitPrice };
}

function normalizeManualAdjustmentValue(value = 0) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function applyManualAdjustmentToTotal(baseTotal = 0, manualAdjustment = 0) {
  return Math.max(Number(baseTotal || 0) + normalizeManualAdjustmentValue(manualAdjustment), 0);
}

function getAdjustmentPublicLabel(value = 0) {
  const number = normalizeManualAdjustmentValue(value);
  return number >= 0 ? 'Custo Operacional' : 'Desconto Aplicado';
}

function buildManualAdjustmentText({ manualAdjustment = 0, manualAdjustmentVisible = false } = {}) {
  const value = normalizeManualAdjustmentValue(manualAdjustment);
  if (!value || !manualAdjustmentVisible) return '';
  const sign = value >= 0 ? '+' : '-';
  return `${getAdjustmentPublicLabel(value)}: ${sign}${formatCurrency(Math.abs(value))}`;
}

function buildManualAdjustmentPdfBlock({ manualAdjustment = 0, manualAdjustmentVisible = false, accentColor = '#CD6839' } = {}) {
  const value = normalizeManualAdjustmentValue(manualAdjustment);
  if (!value || !manualAdjustmentVisible) return '';
  const label = getAdjustmentPublicLabel(value);
  const explanation = value >= 0 ? 'Acréscimo comercial aplicado ao orçamento:' : 'Redução comercial aplicada ao orçamento:';
  return `
    <div style="margin:-8px 0 24px;border:1px solid #f0e2d8;border-radius:18px;padding:16px;background:#fff;">
      <p style="margin:0 0 6px;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.18em;color:#9a7b69;">${label}</p>
      <p style="margin:0;font-size:13px;color:#333;line-height:1.65;">
        ${explanation}
        <strong style="color:${accentColor};">${value >= 0 ? '+' : '-'}${formatCurrency(Math.abs(value))}</strong>
      </p>
    </div>
  `;
}

function normalizePercent(value = 0) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return 0;
  return Math.max(number, 0);
}

function calculateCommercialAdjustment({
  basePrice = 0,
  totalCost = 0,
  totalQuantity = 1,
  marginPercent = 0,
  discountPercent = 0,
  discountCode = '',
} = {}) {
  const safeBasePrice = Math.max(Number(basePrice || 0), 0);
  const safeTotalCost = Math.max(Number(totalCost || 0), 0);
  const safeQuantity = Math.max(Number(totalQuantity || 0), 1);
  const safeMarginPercent = normalizePercent(marginPercent);
  const safeDiscountPercent = normalizePercent(discountPercent);
  const safeDiscountCode = String(discountCode || '').trim();

  const priceBeforeDiscount = safeMarginPercent > 0 && safeTotalCost > 0
    ? safeTotalCost * (1 + safeMarginPercent / 100)
    : safeBasePrice;

  const discountValue = safeDiscountPercent > 0
    ? priceBeforeDiscount * (safeDiscountPercent / 100)
    : 0;

  const finalPrice = Math.max(priceBeforeDiscount - discountValue, 0);
  const unitPrice = safeQuantity > 0 ? finalPrice / safeQuantity : finalPrice;

  return {
    basePrice: safeBasePrice,
    marginPercent: safeMarginPercent,
    priceBeforeDiscount,
    discountCode: safeDiscountCode,
    discountPercent: safeDiscountPercent,
    discountValue,
    finalPrice,
    unitPrice,
  };
}

function buildDiscountText({ discountCode = '', discountPercent = 0, discountValue = 0 } = {}) {
  if (!(Number(discountPercent || 0) > 0 && Number(discountValue || 0) > 0)) return '';
  const code = String(discountCode || '').trim();
  const codeText = code ? `Cupom ${code}` : 'Desconto aplicado';
  return `${codeText}: ${discountPercent}% (-${formatCurrency(discountValue)})`;
}

function buildItemsIncludeList(items = []) {
  const safeItems = normalizeQuoteItems(items);
  return safeItems.map((item) => {
    const quantity = Number(item.quantity || 0);
    const unitPrice = Number(item.unitPrice || 0);
    const totalPrice = Number(item.totalPrice || 0);
    const name = item.productName || 'Produto';
    return `${quantity} un. de ${name} — ${formatCurrency(unitPrice)} un. — subtotal ${formatCurrency(totalPrice)}`;
  });
}

function resolveIncludeList(includeList = [], items = []) {
  const itemIncludes = buildItemsIncludeList(items);
  if (itemIncludes.length) return itemIncludes;
  if (Array.isArray(includeList) && includeList.length) return includeList;
  return DEFAULT_INCLUDE_LIST;
}

function looksLikeItemIncludeLine(value = '') {
  return /^\s*[\d.,]+\s*un\.?\s+de\s+.+?\s+[—-]\s+(?:R\$\s?)?[\d.]+,\d{2}\s*un\.?\s+[—-]\s+subtotal\s+(?:R\$\s?)?[\d.]+,\d{2}/i
    .test(String(value || '').trim());
}

function resolvePdfIncludeList(includeList = []) {
  const lines = Array.isArray(includeList) ? includeList : normalizeLines(includeList);
  const cleanLines = lines
    .map((line) => String(line || '').trim())
    .filter(Boolean)
    .filter((line) => !looksLikeItemIncludeLine(line));

  return cleanLines.length ? cleanLines : DEFAULT_INCLUDE_LIST;
}


function buildItemsText(items = []) {
  const safeItems = normalizeQuoteItems(items);
  if (!safeItems.length) return '';

  return safeItems.map((item, index) => {
    const quantity = Number(item.quantity || 0);
    const unitPrice = Number(item.unitPrice || 0);
    const totalPrice = Number(item.totalPrice || 0);
    const adjustment = Number(item.manualPriceAdjustment || 0);
    const adjustmentNote = adjustment && item.manualPriceReasonMode !== 'hidden'
      ? `\n   • ${item.manualPriceReasonLabel || getAdjustmentPublicLabel(adjustment)}: ${adjustment > 0 ? '+' : '-'}${formatCurrency(Math.abs(adjustment))}`
      : '';
    return `${index + 1}. ${item.productName || 'Produto'}\n   • Quantidade: ${quantity} un.\n   • Unitário: ${formatCurrency(unitPrice)}\n   • Subtotal: ${formatCurrency(totalPrice)}${adjustmentNote}`;
  }).join('\n');
}

function buildItemsHtml(items = []) {
  return normalizeQuoteItems(items).map((item) => `
    <tr>
      <td style="padding:12px;border-bottom:1px solid #eee;">${item.productName}</td>
      <td style="padding:12px;border-bottom:1px solid #eee;text-align:center;">${item.quantity}</td>
      <td style="padding:12px;border-bottom:1px solid #eee;text-align:right;">${formatCurrency(item.unitPrice)}</td>
      <td style="padding:12px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${formatCurrency(item.totalPrice)}</td>
    </tr>
  `).join('');
}


function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}


function buildItemCommercialAdjustmentNote(item = {}) {
  const adjustment = Number(item.manualPriceAdjustment || 0);
  const visible = Boolean(item.manualPriceVisible ?? (item.manualPriceReasonMode !== 'hidden'));
  if (!adjustment || !visible || item.manualPriceReasonMode === 'hidden') return '';
  const label = item.manualPriceReasonLabel || getAdjustmentPublicLabel(adjustment);
  return `<span style="display:block;margin-top:4px;font-size:10px;color:#8b7b72;line-height:1.45;">${escapeHtml(label)}: ${adjustment > 0 ? '+' : '-'}${formatCurrency(Math.abs(adjustment))}</span>`;
}

function buildProfessionalItemsRows(items = []) {
  const safeItems = normalizeQuoteItems(items);

  return safeItems.map((item, index) => {
    const quantity = Number(item.quantity || 0);
    const unitPrice = Number(item.unitPrice || 0);
    const totalPrice = Number(item.totalPrice || 0);
    const name = escapeHtml(item.productName || 'Produto');
    const adjustmentNote = buildItemCommercialAdjustmentNote(item);

    return `
      <tr>
        <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;vertical-align:top;">
          <strong style="display:block;color:#333;font-size:13px;margin-bottom:3px;">${index + 1}. ${name}</strong>
          <span style="font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#9a7b69;">Item do orçamento</span>
          ${adjustmentNote}
        </td>
        <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:center;vertical-align:top;color:#333;font-weight:bold;">${quantity}</td>
        <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:right;vertical-align:top;color:#333;">${formatCurrency(unitPrice)}</td>
        <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:right;vertical-align:top;color:#333;font-weight:bold;">${formatCurrency(totalPrice)}</td>
      </tr>
    `;
  }).join('\n');
}

export function buildQuoteText({
  productName = 'Orçamento Profissional',
  customerName = '',
  batch = 1,
  finalPrice = 0,
  unitPrice = 0,
  items = [],
  includeList = [],
  deadlineText = 'A combinar conforme agenda.',
  notes = '',
  discountCode = '',
  discountPercent = 0,
  discountValue = 0,
  priceBeforeDiscount = 0,
  manualAdjustment = 0,
  manualAdjustmentVisible = false,
} = {}) {
  const customerLine = customerName ? `👤 *Cliente:* ${customerName}\n` : '';
  const safeItems = normalizeQuoteItems(items);
  const hasItems = safeItems.length > 0;
  const totals = hasItems
    ? calculateQuoteItemsTotals(safeItems)
    : { totalQuantity: Number(batch) || 1, unitPrice: Number(unitPrice) || 0, finalPrice: Number(finalPrice) || 0 };
  const displayFinalPrice = Number(finalPrice || totals.finalPrice || 0);
  const displayUnitPrice = Number(unitPrice || totals.unitPrice || 0);
  const manualAdjustmentLine = buildManualAdjustmentText({ manualAdjustment, manualAdjustmentVisible });
  const manualAdjustmentSection = manualAdjustmentLine ? `\n➕ *${manualAdjustmentLine}*` : '';
  const discountLine = buildDiscountText({ discountCode, discountPercent, discountValue });
  const discountSection = discountLine
    ? `\n🎟 *${discountLine}*${Number(priceBeforeDiscount || 0) > 0 ? `\n💰 *Valor antes do desconto:* ${formatCurrency(priceBeforeDiscount)}` : ''}`
    : '';
  const itemsSection = hasItems
    ? `🧾 *Itens do orçamento:*\n${buildItemsText(safeItems)}\n\n📦 *Quantidade total:* ${totals.totalQuantity} unidade(s)\n`
    : `🛍️ *Produto:* ${productName}\n📦 *Quantidade:* ${batch} unidade(s)\n`;

  const includeSection = resolveIncludeList(includeList, safeItems).map((item) => `- ${item}`).join('\n');

  const notesSection = String(notes || '').trim()
    ? `\n📝 *Observações:*\n${String(notes).trim()}\n`
    : '';

  const templates = getQuoteTemplates();
  if (templates.whatsappTemplate) {
    return applyQuoteTemplate(templates.whatsappTemplate, {
      cabecalho: templates.whatsappHeader || '✨ *CABANA CRIATIVA - ORÇAMENTO* ✨',
      rodape: templates.whatsappFooter || '_Para confirmar seu pedido, responda esta mensagem!_',
      cliente: customerName || '',
      clienteLinha: customerLine,
      produto: productName,
      itens: itemsSection,
      desconto: discountSection ? `${discountSection}\n` : '',
      ajuste: manualAdjustmentSection ? `${manualAdjustmentSection}\n` : '',
      total: formatCurrency(displayFinalPrice),
      unitario: formatCurrency(displayUnitPrice),
      prazo: deadlineText,
      incluso: includeSection,
      observacoes: notesSection,
      empresa: templates.companyName || '',
      site: templates.siteUrl || '',
    }).trim();
  }

  return `✨ *CABANA CRIATIVA - ORÇAMENTO* ✨\n\n${customerLine}${itemsSection}${discountSection}${manualAdjustmentSection}\n💎 *Investimento total:* ${formatCurrency(displayFinalPrice)}\n🔖 *Referência unitária média:* ${formatCurrency(displayUnitPrice)}\n\n✅ *O que está incluso:*\n${includeSection}\n\n⏳ *Prazo:* ${deadlineText}${notesSection}\n_Para confirmar seu pedido, responda esta mensagem!_`;
}

export function buildStatusMessage({ customerName = '', productName = 'seu pedido', status = 'created', siteUrl = '', quote = {} } = {}) {
  const greeting = customerName ? `Olá, ${customerName}!` : 'Olá!';
  const ecosystemCta = siteUrl
    ? `

Conheça também nosso catálogo e novidades da Cabana Criativa: ${siteUrl}`
    : '';

  const messages = {
    created: `${greeting} Recebemos seu pedido na Cabana Criativa e seu orçamento de *${productName}* já entrou em preparação.

Estamos organizando os detalhes para te enviar uma proposta completa, clara e caprichada. Dentro de instantes você receberá o orçamento para conferência.`,
    sent: `${greeting} Seu orçamento de *${productName}* foi enviado para conferência.

Dê uma olhadinha nos itens, quantidades, prazo e investimento total. Se quiser ajustar quantidade, tema ou algum detalhe, é só responder por aqui.`,
    approved: `${greeting} Que bom! Seu orçamento de *${productName}* foi aprovado.

Para iniciarmos a produção, o pedido passa a vigorar após o recebimento dos 50% de entrada combinados. Assim que o pagamento for confirmado, avisaremos por aqui e iniciaremos a confecção.`,
    not_approved: `${greeting} Obrigada pelo retorno sobre o orçamento de *${productName}*.

Sem problema. Vamos deixar essa proposta registrada por aqui. Se quiser ajustar quantidade, tema, prazo ou valor em outro momento, é só responder esta mensagem e preparamos uma nova opção para você.`,
    cancelled: `${greeting} Passando para confirmar que o orçamento de *${productName}* foi cancelado/encerrado neste momento.

Caso queira retomar depois, podemos preparar uma nova proposta atualizada conforme disponibilidade, prazo e detalhes do pedido.`,
    paid_50: `${greeting} Confirmamos o recebimento dos 50% iniciais do pedido de *${productName}*.

Agora seu pedido entra oficialmente em confecção. Vamos cuidar de cada detalhe e te avisaremos sobre o andamento. Em caso de desistência após o início da produção, esse sinal poderá ser usado parcial ou integralmente para cobrir insumos e custos iniciais já assumidos.`,
    paid_100: `${greeting} Confirmamos o pagamento integral do seu pedido de *${productName}*.

Muito obrigado pela confiança! Agora seguiremos com a finalização e combinaremos os próximos detalhes da entrega por aqui.`,
    produced_unpaid: `${greeting} Seu pedido de *${productName}* já está pronto.

Para liberar a entrega/retirada, ainda falta confirmar o pagamento integral. Assim que o pagamento for concluído, combinamos a retirada ou entrega por aqui.`,
    produced_paid: `${greeting} Seu pedido de *${productName}* está pronto e com pagamento confirmado.

Agora falta apenas alinharmos a melhor forma de retirada ou entrega. Pode responder por aqui para combinarmos os detalhes.`,
    completed: `${greeting} Seu pedido de *${productName}* foi concluído.

Muito obrigada por confiar no nosso trabalho! Esperamos que cada detalhe encante você e torne esse momento ainda mais especial.${ecosystemCta}`,
  };

  const custom = getCustomQuoteStatus(status);
  if (custom?.message) {
    return applyStatusTemplate(custom.message, { greeting, customerName, productName, siteUrl, status, quote });
  }

  return messages[status] || messages.created;
}

export function buildPdfHtml({
  quoteId = '000',
  date = new Date(),
  customerName = '',
  productName = 'Orçamento Cabana Criativa',
  batch = 1,
  finalPrice = 0,
  unitPrice = 0,
  items = [],
  recipeItems = [],
  notes = [],
  includeList = [],
  deadlineText = 'A combinar conforme agenda.',
  status = 'created',
  quoteText = '',
  discountCode = '',
  discountPercent = 0,
  discountValue = 0,
  priceBeforeDiscount = 0,
  marginPercent = 0,
  desiredPrice = 0,
  manualAdjustment = 0,
  manualAdjustmentVisible = false,
  manualAdjustmentNote = '',
  companyName = '',
  pdfSubtitle = '',
  pdfFooter = '',
  pdfAccentColor = '',
  planKey = 'free',
  canEditPdfFooter = false,
  canUsePdfIdentity = false,
} = {}) {
  const safeItems = resolvePdfItems({ items, includeList, quoteText });
  const hasItems = safeItems.length > 0;
  const totals = hasItems
    ? calculateQuoteItemsTotals(safeItems)
    : { totalQuantity: Number(batch) || 1, unitPrice: Number(unitPrice) || 0, finalPrice: Number(finalPrice) || 0 };
  const displayFinalPrice = Number(finalPrice || (hasItems ? totals.finalPrice : 0));
  const displayUnitPrice = Number(unitPrice || (hasItems ? totals.unitPrice : 0));
  const displayQuantity = hasItems ? totals.totalQuantity : Number(batch || 1);
  const displayPriceBeforeDiscount = Number(priceBeforeDiscount || displayFinalPrice || 0);
  const hasDiscount = Number(discountPercent || 0) > 0 && Number(discountValue || 0) > 0;
  const normalizedPlanKey = String(planKey || 'free').toLowerCase();
  const isPremiumPdf = Boolean(canUsePdfIdentity || normalizedPlanKey === 'premium' || normalizedPlanKey === 'admin');
  const canUseCustomFooter = Boolean(canEditPdfFooter || isPremiumPdf);
  const templates = getQuoteTemplates();
  const effectivePdfSubtitle = String(pdfSubtitle || '').trim() || templates.pdfSubtitle || '';
  const effectivePdfFooter = String(pdfFooter || '').trim() || templates.pdfFooter || '';
  const brandName = escapeHtml(isPremiumPdf ? (companyName || 'Orçamento Profissional') : 'Orçamento Profissional');
  const brandSubtitle = escapeHtml(isPremiumPdf ? (effectivePdfSubtitle || 'Proposta comercial personalizada') : 'Proposta comercial personalizada');
  const defaultFooterText = 'Obrigada por confiar no nosso trabalho artesanal. Cada detalhe é pensado com carinho para tornar seu momento ainda mais especial.';
  const brandFooter = escapeHtml(String(effectivePdfFooter || '').trim() ? effectivePdfFooter : defaultFooterText);
  const showToolSignature = !isPremiumPdf;
  const accentColor = isPremiumPdf && /^#[0-9A-Fa-f]{6}$/.test(String(pdfAccentColor || '')) ? pdfAccentColor : '#CD6839';
  const manualAdjustmentBlock = buildManualAdjustmentPdfBlock({ manualAdjustment, manualAdjustmentVisible, accentColor });
  const includes = resolvePdfIncludeList(includeList);
  const notesList = Array.isArray(notes) && notes.length
    ? notes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
    : '<li>Validade deste orçamento: 7 dias, salvo combinação diferente no atendimento.</li><li>Produção iniciada mediante aprovação e pagamento da entrada combinada.</li>';
  const singleRow = `
    <tr>
      <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;vertical-align:top;">
        <strong style="display:block;color:#333;font-size:13px;margin-bottom:3px;">${escapeHtml(productName)}</strong>
        <span style="font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#9a7b69;">Item do orçamento</span>
      </td>
      <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:center;font-weight:bold;">${Number(batch || 1)}</td>
      <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:right;">${formatCurrency(unitPrice)}</td>
      <td style="padding:14px 12px;border-bottom:1px solid #f0e2d8;text-align:right;font-weight:bold;">${formatCurrency(finalPrice)}</td>
    </tr>
  `;

  return `
    <div style="max-width:920px;margin:0 auto;background:#fff;font-family:Arial,sans-serif;color:#333;">
      <div style="padding:34px 38px 28px;background:linear-gradient(135deg,#FDF8F3 0%,#fff 58%,#F7ECE4 100%);border-bottom:4px solid ${accentColor};">
        <div style="display:flex;justify-content:space-between;gap:28px;align-items:flex-start;">
          <div>
            <p style="margin:0 0 8px;font-size:10px;font-weight:bold;letter-spacing:.22em;text-transform:uppercase;color:#8C9F80;">Proposta comercial</p>
            <h1 style="font-family:'Playfair Display',Georgia,serif;color:${accentColor};margin:0;font-size:34px;line-height:1;">${brandName}</h1>
            <p style="font-size:12px;margin:8px 0 0;color:#6f625c;line-height:1.55;">${brandSubtitle}</p>
          </div>
          <div style="text-align:right;min-width:210px;">
            <p style="font-size:13px;font-weight:bold;margin:0;color:#333;">ORÇAMENTO #${escapeHtml(quoteId)}</p>
            <p style="font-size:11px;color:#8b7b72;margin:6px 0 0;">Emitido em ${formatDate(date)}</p>
            <p style="display:inline-block;margin:12px 0 0;padding:7px 10px;border-radius:999px;background:rgba(140,159,128,.14);color:#61735a;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.12em;">${getQuoteStatusLabel(status)}</p>
          </div>
        </div>
      </div>

      <div style="padding:30px 38px;">
        <div style="display:grid;grid-template-columns:1.2fr .8fr;gap:18px;margin-bottom:24px;">
          <div style="border:1px solid #f0e2d8;border-radius:18px;padding:16px;background:#fffaf6;">
            <p style="margin:0 0 6px;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.18em;color:#9a7b69;">Cliente</p>
            <h2 style="margin:0;font-size:20px;color:#333;line-height:1.2;">${escapeHtml(customerName || 'Não informado')}</h2>
            <p style="margin:10px 0 0;font-size:12px;color:#6f625c;line-height:1.55;">${escapeHtml(productName || 'Orçamento Cabana Criativa')}</p>
          </div>

          <div style="border:1px solid #f0e2d8;border-radius:18px;padding:16px;background:#fff;">
            <p style="margin:0 0 6px;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.18em;color:#9a7b69;">Prazo informado</p>
            <p style="margin:0;font-size:13px;color:#333;line-height:1.55;font-weight:bold;">${escapeHtml(deadlineText || 'A combinar conforme agenda.')}</p>
          </div>
        </div>

        <table style="width:100%;border-collapse:separate;border-spacing:0;margin-bottom:24px;border:1px solid #f0e2d8;border-radius:18px;overflow:hidden;">
          <thead>
            <tr style="background:${accentColor};color:white;">
              <th style="padding:12px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.12em;">Item / Descrição</th>
              <th style="padding:12px;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:.12em;width:90px;">Qtd</th>
              <th style="padding:12px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:.12em;width:130px;">Unitário</th>
              <th style="padding:12px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:.12em;width:130px;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${hasItems ? buildProfessionalItemsRows(safeItems) : singleRow}
          </tbody>
        </table>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:24px;">
          <div style="border-radius:16px;background:#FDF8F3;border:1px solid #f0e2d8;padding:14px;text-align:center;">
            <p style="margin:0 0 5px;color:#8b7b72;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.14em;">Quantidade total</p>
            <strong style="font-size:19px;color:#333;">${displayQuantity} un.</strong>
          </div>
          <div style="border-radius:16px;background:#FDF8F3;border:1px solid #f0e2d8;padding:14px;text-align:center;">
            <p style="margin:0 0 5px;color:#8b7b72;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.14em;">Unitário médio</p>
            <strong style="font-size:19px;color:#333;">${formatCurrency(displayUnitPrice)}</strong>
          </div>
          <div style="border-radius:16px;background:#333;border:1px solid #333;padding:14px;text-align:center;">
            <p style="margin:0 0 5px;color:rgba(255,255,255,.58);font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.14em;">Investimento total</p>
            <strong style="font-size:22px;color:#fff;">${formatCurrency(displayFinalPrice)}</strong>
          </div>
        </div>

        ${hasDiscount ? `
          <div style="margin:-8px 0 24px;border:1px solid #f0e2d8;border-radius:18px;padding:16px;background:#fffaf6;">
            <p style="margin:0 0 6px;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.18em;color:#9a7b69;">Desconto aplicado</p>
            <p style="margin:0;font-size:13px;color:#333;line-height:1.65;">
              ${escapeHtml(discountCode ? `Cupom ${discountCode}` : 'Cupom promocional')}:
              <strong>${Number(discountPercent || 0)}% de desconto</strong>
              (-${formatCurrency(discountValue)})
            </p>
            <p style="margin:6px 0 0;font-size:11px;color:#8b7b72;">Valor antes do desconto: ${formatCurrency(displayPriceBeforeDiscount)}</p>
          </div>
        ` : ''}

        ${manualAdjustmentBlock}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px;">
          <div style="border:1px solid #f0e2d8;border-radius:18px;padding:16px;">
            <h3 style="margin:0 0 10px;font-family:'Playfair Display',Georgia,serif;color:${accentColor};font-size:20px;">O que está incluso</h3>
            <ul style="font-size:12px;color:#5f5652;padding-left:18px;margin:0;line-height:1.75;">${includes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
          </div>

          <div style="border:1px solid #f0e2d8;border-radius:18px;padding:16px;background:#fffaf6;">
            <h3 style="margin:0 0 10px;font-family:'Playfair Display',Georgia,serif;color:${accentColor};font-size:20px;">Condições</h3>
            <ul style="font-size:12px;color:#5f5652;padding-left:18px;margin:0;line-height:1.75;">
              <li>Entrada de 50% para início da produção, quando aplicável.</li>
              <li>Saldo restante combinado para entrega ou retirada.</li>
              <li>Alterações após aprovação podem alterar prazo e valor.</li>
            </ul>
          </div>
        </div>

        <div style="margin-top:20px;border:1px solid #f0e2d8;border-radius:18px;padding:16px;">
          <h3 style="margin:0 0 10px;font-family:'Playfair Display',Georgia,serif;color:${accentColor};font-size:20px;">Observações</h3>
          <ul style="font-size:11px;color:#666;padding-left:18px;margin:0;line-height:1.7;">${notesList}</ul>
        </div>

        <div style="margin-top:28px;padding-top:18px;border-top:1px solid #f0e2d8;text-align:center;">
          <p style="margin:0;color:#8C9F80;font-weight:bold;font-size:12px;letter-spacing:.08em;text-transform:uppercase;">${brandFooter}</p>
          ${showToolSignature ? `<p style="margin:7px 0 0;color:#b09b8d;font-size:9px;">Criado com Gestão de Personalizados</p>` : ''}
        </div>
      </div>
    </div>
  `;
}

export function createQuoteRecord({
  productName = 'Orçamento Cabana Criativa',
  customerId = null,
  customerName = '',
  customerPhone = '',
  phone = '',
  whatsapp = '',
  customerWhatsapp = '',
  customerEmail = '',
  batch = 1,
  finalPrice = 0,
  unitPrice = 0,
  items = [],
  recipeItems = [],
  laborCost = 0,
  operationalCost = 0,
  totalMatCost = 0,
  includeList = [],
  deadlineText = 'A combinar conforme agenda.',
  notes = '',
  status = 'created',
  discountCode = '',
  discountPercent = 0,
  marginPercent = 0,
  desiredPrice = 0,
  manualAdjustment = 0,
  manualAdjustmentVisible = false,
  manualAdjustmentNote = '',
  campaignName = '',
  campaign = '',
  category = '',
} = {}) {
  const normalizedItems = normalizeQuoteItems(items);
  const normalizedIncludeList = resolveIncludeList(includeList, normalizedItems);
  const totals = normalizedItems.length
    ? calculateQuoteItemsTotals(normalizedItems)
    : { finalPrice: Number(finalPrice) || 0, unitPrice: Number(unitPrice) || 0, totalQuantity: Number(batch) || 1, totalCost: Number(totalMatCost) || 0 };
  const commercial = calculateCommercialAdjustment({
    basePrice: totals.finalPrice,
    totalCost: totals.totalCost || totalMatCost || 0,
    totalQuantity: totals.totalQuantity || batch || 1,
    marginPercent,
    discountPercent,
    discountCode,
  });
  const normalizedProductName = normalizedItems.length ? (productName || `Orçamento com ${normalizedItems.length} item(ns)`) : productName;
  const normalizedDesiredPrice = Number(typeof desiredPrice !== 'undefined' ? desiredPrice : 0) || 0;
  const normalizedManualAdjustment = normalizeManualAdjustmentValue(manualAdjustment);
  const adjustedFinalPrice = applyManualAdjustmentToTotal(commercial.finalPrice, normalizedManualAdjustment);
  const adjustedUnitPrice = (totals.totalQuantity || batch || 1) > 0 ? adjustedFinalPrice / (totals.totalQuantity || batch || 1) : adjustedFinalPrice;

  return {
    customerId,
    customerName,
    customerPhone: customerPhone || phone || whatsapp || customerWhatsapp || '',
    phone: customerPhone || phone || whatsapp || customerWhatsapp || '',
    whatsapp: customerPhone || phone || whatsapp || customerWhatsapp || '',
    customerWhatsapp: customerPhone || phone || whatsapp || customerWhatsapp || '',
    customerEmail,
    campaignName: String(campaignName || campaign || category || 'Sem campanha').trim() || 'Sem campanha',
    campaign: String(campaignName || campaign || category || 'Sem campanha').trim() || 'Sem campanha',
    category: String(campaignName || campaign || category || 'Sem campanha').trim() || 'Sem campanha',
    productName: normalizedProductName,
    batch: totals.totalQuantity || batch,
    basePrice: commercial.basePrice,
    priceBeforeDiscount: commercial.priceBeforeDiscount,
    finalPrice: adjustedFinalPrice,
    unit: adjustedUnitPrice,
    marginPercent: commercial.marginPercent,
    discountCode: commercial.discountCode,
    discountPercent: commercial.discountPercent,
    discountValue: commercial.discountValue,
    desiredPrice: normalizedDesiredPrice,
    manualAdjustment: normalizedManualAdjustment,
    manualAdjustmentVisible: Boolean(manualAdjustmentVisible),
    manualAdjustmentNote: String(manualAdjustmentNote || '').trim(),
    items: normalizedItems,
    recipeItems,
    laborCost,
    operationalCost,
    totalMatCost,
    includeList: normalizedIncludeList,
    deadlineText,
    notes,
    status,
    quoteText: buildQuoteText({
      productName: normalizedProductName,
      customerName,
      batch: totals.totalQuantity || batch,
      finalPrice: adjustedFinalPrice,
      unitPrice: adjustedUnitPrice,
      items: normalizedItems,
      includeList: normalizedIncludeList,
      deadlineText,
      notes,
      discountCode: commercial.discountCode,
      discountPercent: commercial.discountPercent,
      discountValue: commercial.discountValue,
      priceBeforeDiscount: commercial.priceBeforeDiscount,
      manualAdjustment: normalizedManualAdjustment,
      manualAdjustmentVisible: Boolean(manualAdjustmentVisible),
    }),
  };
}

export function normalizeQuoteFormData(formData = {}) {
  const includeList = Array.isArray(formData.includeList) ? formData.includeList : normalizeLines(formData.includeListText || '');
  return createQuoteRecord({ ...formData, includeList });
}
