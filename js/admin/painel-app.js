import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  writeBatch,
  query,
  orderBy
} from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';
import { auth, db } from '../../firebase-config.js';
import { normalizeInstagramValue, normalizeSiteUrl, normalizeWhatsAppLink, normalizeWhatsAppNumber } from '../shared/utils.js';

const DEFAULT_SETTINGS = {
  whatsapp: '5581987995009',
  instagram: 'cabanacriativa.atelie',
  channel: '0029VbBAsX2DZ4LWyFjGF02Z',
  whatsappGroup: '',
  siteUrl: 'cabanacriativa.com.br',
  defaultMsg: 'Olá! Quero consultar disponibilidade, personalização e valores na Cabana Criativa.',
  heroPrimaryLabel: 'Ver produtos ativos',
  catalogosUrl: 'https://cabanacriativa.com.br/catalogos',
  heroSecondaryLabel: 'Consultar disponibilidade',
  sectionWhatsappLabel: 'Consultar disponibilidade',
  heroSecondaryMsg: 'Olá! Quero consultar a disponibilidade de um trabalho realizado pela Cabana Criativa.',
  productMsgTemplate: 'Olá! Vi este trabalho realizado pela Cabana Criativa e quero consultar disponibilidade para produzir/adaptar algo nesse estilo: {{produto}}\n\nLink da referência: {{link}}'
};

const DEFAULT_HOME = {
  heroBadge: 'Vitrine de trabalhos realizados',
  heroTitleHtml: 'Trabalhos personalizados <span class="text-brandPrimary italic">já realizados</span> para inspirar sua próxima criação.',
  heroDescription: 'Esta página reúne referências e criações que já passaram pela Cabana Criativa. Nem tudo está ativo continuamente: para consultar disponibilidade, prazo e possibilidade de produção, fale com a gente pelo WhatsApp.',
  heroImage: 'https://i.imgur.com/r5cCCg6.jpeg',
  heroCardTitle: 'Referência real',
  heroCardSubtitle: 'Disponibilidade variável ✨',
  catalogTitle: 'Trabalhos realizados para inspirar sua encomenda',
  catalogDescription: 'Os itens abaixo são referências de trabalhos já realizados. Para produtos ativos, coleções e funcionalidades de shopping, acesse a área de catálogos online.',
  catalogosCtaTitle: 'Quer consultar produtos ativos?',
  catalogosCtaText: 'A home é uma vitrine de trabalhos realizados. Para produtos ativos, coleções e futuras funções de shopping, siga para a página de catálogos online.',
  catalogosCtaLabel: 'Ir para catálogos ativos',
  cardBadge: 'Trabalho realizado',
  cardNoticeTitle: 'Vitrine de referência',
  cardNoticeText: 'Disponibilidade, adaptação e valores sob consulta',
  cardDetailsLabel: 'Ver detalhes',
  cardConsultLabel: 'Consultar disponibilidade',
  howBadge: 'Como funciona',
  howTitle: 'Da inspiração à consulta personalizada',
  howDescription: 'A home serve como vitrine de trabalhos realizados. A consulta acontece pelo WhatsApp, e os produtos ativos ficam na página de catálogos online.',
  howSteps: [
    { icon: 'fas fa-heart', title: '1. Veja as referências', text: 'Use os trabalhos realizados como inspiração para sua ideia.' },
    { icon: 'fab fa-whatsapp', title: '2. Consulte disponibilidade', text: 'Clique no WhatsApp e envie a referência, tema, quantidade e prazo.' },
    { icon: 'fas fa-file-signature', title: '3. Validamos possibilidades', text: 'Verificamos se o modelo está ativo, se pode ser adaptado ou se há opção similar.' },
    { icon: 'fas fa-gift', title: '4. Pedido sob encomenda', text: 'Com tudo aprovado, seguimos para produção personalizada com cuidado.' }
  ],
  ctaBadge: 'Atendimento direto',
  ctaTitle: 'Gostou de algum trabalho? Consulte disponibilidade no WhatsApp.',
  ctaDescription: 'Envie a referência que gostou, o tema desejado, quantidade e data do evento. Para produtos ativos com experiência de shopping, acesse nossa página de catálogos online.',
  ctaCardTitle: 'Para agilizar sua consulta',
  ctaChecklist: ['Nome, print ou link da referência', 'Tema ou estilo desejado', 'Quantidade aproximada', 'Prazo ou data do evento'],
  faqTitle: 'Perguntas que ajudam a decidir mais rápido',
  faqs: [
    { question: 'Os valores estão no site?', answer: 'Não. Nosso site funciona como catálogo consultivo, porque o valor pode variar conforme quantidade, acabamento, personalização e prazo.' },
    { question: 'Vocês personalizam no tema da minha festa?', answer: 'Sim. No atendimento, alinhamos o tema, estilo, detalhes e referências para verificar as possibilidades de personalização.' },
    { question: 'Como faço para pedir orçamento?', answer: 'Basta clicar em qualquer botão de WhatsApp do site e informar o modelo desejado, a quantidade, o tema e a data do evento.' }
  ],
  testimonialsTitle: 'Quem escolhe a Cabana Criativa busca cuidado em cada detalhe',
  testimonialsDescription: 'Espaço pensado para reunir registros e retornos carinhosos de clientes.',
  testimonials: [
    { image: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=900&q=80', text: 'Carinho, capricho e delicadeza em cada entrega.' },
    { image: 'https://images.unsplash.com/photo-1511988617509-a57c8a288659?auto=format&fit=crop&w=900&q=80', text: 'Atendimento próximo e personalizado do início ao fim.' },
    { image: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=80', text: 'Personalizados feitos para encantar e marcar momentos.' }
  ]
};

const DEFAULT_GESTAO_QUOTE_TEMPLATES = {
  whatsappHeader: '✨ *CABANA CRIATIVA - ORÇAMENTO* ✨',
  whatsappFooter: '_Para confirmar seu pedido, responda esta mensagem!_',
  whatsappTemplate: '{cabecalho}\n\n{clienteLinha}{itens}\n{desconto}{ajuste}💎 *Investimento total:* {total}\n🔖 *Referência unitária média:* {unitario}\n\n✅ *O que está incluso:*\n{incluso}\n\n⏳ *Prazo:* {prazo}{observacoes}\n{rodape}',
  pdfSubtitle: '',
  pdfFooter: '',
};

const DEFAULT_GESTAO_QUOTE_STATUSES = [
  { value: 'created', analyticsGroup: 'open', countsAsOpen: true, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: false, label: 'Criado', title: 'Pedido recebido', text: 'Use para criar expectativa e avisar que a proposta está sendo finalizada antes do envio completo.', button: 'Avisar que está preparando', message: '{{saudacao}} Recebemos sua solicitação/orçamento *{{titulo}}*. Vamos organizar as informações e retornamos com os próximos passos. Total previsto: {{total}}.' },
  { value: 'sent', analyticsGroup: 'sent', countsAsOpen: true, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: false, label: 'Enviado', title: 'Orçamento enviado', text: 'Use quando o orçamento já foi encaminhado para o cliente.', button: 'Reenviar orçamento', message: '{{saudacao}} Seu orçamento *{{titulo}}* foi enviado para análise. Confira os itens, prazo e valor total: {{total}}. Se quiser ajustar algum detalhe, é só nos chamar.' },
  { value: 'approved', analyticsGroup: 'approved', countsAsOpen: false, countsAsRevenue: true, countsAsReceived: false, countsAsCompleted: false, countsAsLost: false, label: 'Autorizado', title: 'Pedido autorizado', text: 'Cliente aprovou e está pronto para seguir para pagamento/produção.', button: 'Confirmar autorização', message: '{{saudacao}} Orçamento *{{titulo}}* autorizado com sucesso. Para iniciarmos a produção com segurança, você pode enviar 50% de sinal ou realizar o pagamento integral. Assim que identificarmos o pagamento, confirmamos o início da produção. Total do pedido: {{total}}.' },
  { value: 'not_approved', analyticsGroup: 'lost', countsAsOpen: false, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: true, label: 'Não autorizado', title: 'Orçamento não autorizado', text: 'Registre propostas recusadas sem perder histórico.', button: 'Registrar retorno', message: '{{saudacao}} Tudo bem, registramos que o orçamento *{{titulo}}* não seguirá neste momento. Se quiser ajustar tema, quantidade, prazo ou valor depois, será um prazer preparar uma nova proposta. Conheça também outros trabalhos em {{linkCatalogo}}.' },
  { value: 'cancelled', analyticsGroup: 'lost', countsAsOpen: false, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: true, label: 'Cancelado', title: 'Pedido cancelado', text: 'Use quando a proposta foi encerrada.', button: 'Confirmar cancelamento', message: '{{saudacao}} Confirmamos o cancelamento do pedido/orçamento *{{titulo}}*. Caso queira retomar futuramente ou solicitar uma nova versão, estamos à disposição. Você também pode ver outras opções em {{linkCatalogo}}.' },
  { value: 'paid_50', analyticsGroup: 'paid', countsAsOpen: false, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: false, countsAsLost: false, label: 'Pago 50%', title: 'Pagamento inicial recebido', text: 'Entrada recebida. Confirme produção, prazo e próximos passos com segurança.', button: 'Confirmar entrada', message: '{{saudacao}} Confirmamos o recebimento de 50% do pedido *{{titulo}}*. Com esse sinal, seguimos para iniciar a produção conforme combinado. Observação importante: em caso de desistência após o início da produção, parte ou todo o valor do sinal poderá ser usado para cobrir insumos, personalização e custos iniciais já realizados. Total do pedido: {{total}}.' },
  { value: 'paid_100', analyticsGroup: 'paid', countsAsOpen: false, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: false, countsAsLost: false, label: 'Pago 100%', title: 'Pagamento integral recebido', text: 'Use quando o cliente quitou o valor integral do pedido.', button: 'Confirmar pagamento total', message: '{{saudacao}} Confirmamos o pagamento integral do pedido *{{titulo}}*. Obrigado pela confiança! A produção seguirá conforme combinado e avisaremos assim que houver atualização. Total confirmado: {{total}}.' },
  { value: 'completed', analyticsGroup: 'completed', countsAsOpen: false, countsAsRevenue: true, countsAsReceived: true, countsAsCompleted: true, countsAsLost: false, label: 'Concluído', title: 'Pedido finalizado', text: 'Use para avisar que o pedido foi finalizado ou entregue.', button: 'Avisar conclusão', message: '{{saudacao}} Pedido *{{titulo}}* concluído com sucesso. Muito obrigado pela confiança no nosso trabalho! Será um prazer atender você novamente. Conheça outros trabalhos e novidades em {{linkCatalogo}}.' }
];

const DEFAULT_CATEGORIES = [
  { slug: 'natal', nome: 'Natal 2025', order: 1 },
  { slug: 'natal-biblico', nome: 'Natal Bíblico', order: 2 },
  { slug: 'ano-novo', nome: 'Ano Novo', order: 3 },
  { slug: 'lembrancinhas', nome: 'Lembrancinhas', order: 4 },
];

async function touchSiteVersion() {
  try {
    const ref = doc(db, 'settings', 'site');
    const snap = await getDoc(ref);
    const currentVersion = snap.exists() ? Number(snap.data()?.contentVersion || 0) : 0;
    await setDoc(ref, {
      contentVersion: currentVersion + 1,
      lastPublishedAt: Date.now(),
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (error) {
    console.warn('Falha ao atualizar contentVersion:', error);
  }
}

let products = [];
let categories = [];
let catalogos = [];
let campaigns = [];
let quoteTemplates = [];
let users = [];
let gestaoQuoteSettings = { statuses: JSON.parse(JSON.stringify(DEFAULT_GESTAO_QUOTE_STATUSES)), templates: { ...DEFAULT_GESTAO_QUOTE_TEMPLATES } };
let settings = { ...DEFAULT_SETTINGS };
let homeSettings = JSON.parse(JSON.stringify(DEFAULT_HOME));
let adminProductFilter = { search: '', category: 'todos' };

const els = {
  adminEmail: document.getElementById('admin-email'),
  toast: document.getElementById('toast'),
  dashboardProductList: document.getElementById('dashboard-product-list'),
  metricProducts: document.getElementById('metric-products'),
  metricCategories: document.getElementById('metric-categories'),
  metricCatalogos: document.getElementById('metric-materials'),
  campaignsList: document.getElementById('campaigns-list'),
  quoteTemplatesList: document.getElementById('quote-templates-list'),
  metricUsers: document.getElementById('metric-users'),
  productCategories: document.getElementById('product-categories'),
  productsList: document.getElementById('products-list'),
  categoriesList: document.getElementById('categories-list'),
  catalogosList: document.getElementById('catalogos-list'),
  gestaoUsersList: document.getElementById('gestao-users-list'),
  gestaoUserSearch: document.getElementById('gestao-user-search'),
  gestaoPlanFilter: document.getElementById('gestao-plan-filter'),
  gestaoRoleFilter: document.getElementById('gestao-role-filter'),
  gestaoUserOrder: document.getElementById('gestao-user-order'),
  productImageFields: document.getElementById('product-image-fields'),
  productImagePreview: document.getElementById('product-image-preview'),
  bulkSelectionCount: document.getElementById('bulk-selection-count'),
  gestaoQuotesStatusList: document.getElementById('gestao-quotes-status-list'),
  gestaoQuotesSave: document.getElementById('gestao-quotes-save'),
  gestaoQuotesAddStatus: document.getElementById('gestao-quotes-add-status'),
  gestaoQuoteWhatsappHeader: document.getElementById('gestao-quote-whatsapp-header'),
  gestaoQuoteWhatsappFooter: document.getElementById('gestao-quote-whatsapp-footer'),
  gestaoQuoteWhatsappTemplate: document.getElementById('gestao-quote-whatsapp-template'),
  gestaoQuotePdfSubtitle: document.getElementById('gestao-quote-pdf-subtitle'),
  gestaoQuotePdfFooter: document.getElementById('gestao-quote-pdf-footer'),
};

function showToast(message, ok = true) {
  els.toast.textContent = message;
  els.toast.className = `fixed right-5 bottom-5 rounded-2xl px-5 py-4 text-sm font-semibold shadow-2xl z-50 ${ok ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`;
  els.toast.classList.remove('hidden');
  setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizeImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.includes('imgur.com/') && !raw.includes('i.imgur.com/')) {
    const clean = raw.split('?')[0].split('#')[0].replace(/\/+$/, '');
    const id = clean.split('/').pop();
    if (id && !id.includes('.')) return `https://i.imgur.com/${id}.jpg`;
  }
  return raw;
}

function formatMoney(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));
}

function setActiveTab(tab) {
  document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('active'));
  document.getElementById(tab)?.classList.add('active');

  document.querySelectorAll('.tab-btn').forEach(btn => {
    if (btn.dataset.tab === tab) {
      btn.className = 'tab-btn w-full text-left rounded-2xl px-4 py-3.5 font-semibold bg-brandPrimary text-white';
    } else {
      btn.className = 'tab-btn w-full text-left rounded-2xl px-4 py-3.5 font-semibold hover:bg-brandBg';
    }
  });
}

document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => setActiveTab(btn.dataset.tab)));
document.querySelectorAll('.quick-jump').forEach(btn => btn.addEventListener('click', () => setActiveTab(btn.dataset.tab)));

function addImageField(value = '') {
  const line = document.createElement('div');
  line.className = 'flex gap-2';
  line.innerHTML = `
    <input type="text" class="product-image-input flex-1 rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary" placeholder="https://..." value="${String(value).replace(/"/g, '&quot;')}">
    <button type="button" class="remove-image-line rounded-2xl border border-black/10 px-4 font-semibold">Remover</button>
  `;
  line.querySelector('.product-image-input').addEventListener('input', renderProductImagePreview);
  line.querySelector('.remove-image-line').addEventListener('click', () => {
    line.remove();
    if (!els.productImageFields.children.length) addImageField('');
    renderProductImagePreview();
  });
  els.productImageFields.appendChild(line);
}

function getImageValues() {
  return Array.from(document.querySelectorAll('.product-image-input'))
    .map(input => normalizeImageUrl(input.value))
    .filter(Boolean);
}

function renderProductImagePreview() {
  const images = getImageValues();
  els.productImagePreview.innerHTML = images.length
    ? images.map((src) => `<div class="rounded-2xl overflow-hidden border border-black/5 bg-brandBg aspect-square"><img src="${src}" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<div class=\\'h-full flex items-center justify-center text-xs text-black/45 p-3 text-center\\'>Imagem inválida</div>'"></div>`).join('')
    : '<div class="col-span-3 rounded-2xl border border-dashed border-black/10 p-5 text-sm text-black/50">As prévias das imagens aparecem aqui.</div>';
}

function renderCategoryCheckboxes(selected = []) {
  const html = categories.length
    ? categories.map(cat => `
      <label class="inline-flex items-center gap-2 rounded-2xl border border-black/10 px-3 py-2.5 bg-white">
        <input type="checkbox" value="${cat.slug}" ${selected.includes(cat.slug) ? 'checked' : ''}>
        <span>${cat.nome}</span>
      </label>
    `).join('')
    : '<p class="text-sm text-black/50">Nenhuma categoria cadastrada ainda. Crie na aba de categorias.</p>';
  els.productCategories.innerHTML = html;
}

function getSelectedCategories() {
  return Array.from(els.productCategories.querySelectorAll('input[type="checkbox"]:checked')).map(i => i.value);
}

function getCurrentProductFilter() {
  const term = document.getElementById('product-search')?.value?.toLowerCase().trim() || adminProductFilter.search || '';
  const category = document.getElementById('product-category-filter-admin')?.value || adminProductFilter.category || 'todos';
  adminProductFilter = { search: term, category };
  return adminProductFilter;
}

function getFilteredProductsForAdmin() {
  const { search, category } = getCurrentProductFilter();
  return products.filter(product => {
    const haystack = `${product.nome || ''} ${product.desc || ''} ${(product.categories || []).join(' ')}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    const matchesCategory = category === 'todos' || (product.categories || []).includes(category);
    return matchesSearch && matchesCategory;
  });
}

function renderProductsWithCurrentFilter() {
  renderProducts(getFilteredProductsForAdmin());
}

function fillProductForm(product = null) {
  document.getElementById('product-id').value = product?.id || '';
  document.getElementById('product-name').value = product?.nome || '';
  document.getElementById('product-slug').value = product?.slug || '';
  document.getElementById('product-desc').value = product?.desc || '';
  document.getElementById('product-status').value = product?.status || 'published';
  document.getElementById('product-order').value = Number(product?.order || 0);
  document.getElementById('product-featured').checked = Boolean(product?.featured);
  document.getElementById('product-cover').value = product?.cover || '';
  els.productImageFields.innerHTML = '';
  const images = Array.isArray(product?.images) && product.images.length ? product.images : [''];
  images.forEach(addImageField);
  renderCategoryCheckboxes(product?.categories || []);
  renderProductImagePreview();
}

function fillCategoryForm(category = null) {
  document.getElementById('category-id').value = category?.id || '';
  document.getElementById('category-name').value = category?.nome || '';
  document.getElementById('category-slug').value = category?.slug || '';
  document.getElementById('category-order').value = category?.order ?? '';
}

function fillCatalogoForm(catalogo = null) {
  document.getElementById('catalogo-id').value = catalogo?.id || '';
  document.getElementById('catalogo-nome').value = catalogo?.nome || catalogo?.titulo || '';
  document.getElementById('catalogo-slug').value = catalogo?.slug || '';
  document.getElementById('catalogo-categoria').value = catalogo?.categoria || catalogo?.category || '';
  document.getElementById('catalogo-descricao').value = catalogo?.descricao || catalogo?.description || '';
  document.getElementById('catalogo-pdf').value = catalogo?.pdf || catalogo?.linkPdf || '';
  document.getElementById('catalogo-imagem').value = catalogo?.imagem || catalogo?.capa || catalogo?.image || '';
  document.getElementById('catalogo-botao').value = catalogo?.botaoTexto || catalogo?.buttonText || 'Ver catálogo online';
  document.getElementById('catalogo-whatsapp').value = catalogo?.whatsapp || '';
  document.getElementById('catalogo-msg').value = catalogo?.msgWhatsapp || catalogo?.whatsappMsg || '';
  document.getElementById('catalogo-status').value = catalogo?.status || 'published';
  document.getElementById('catalogo-order').value = Number(catalogo?.order || catalogo?.ordem || 0);
  document.getElementById('catalogo-featured').checked = Boolean(catalogo?.featured || catalogo?.destaque);
  document.getElementById('catalogo-hide-pdf').checked = !Boolean(catalogo?.pdf || catalogo?.linkPdf);
  renderCatalogPageRows(catalogo?.pages || catalogo?.paginas || []);
}

function updateBulkSelectionCount() {
  const count = document.querySelectorAll('.product-bulk-checkbox:checked').length;
  if (els.bulkSelectionCount) els.bulkSelectionCount.textContent = `${count} selecionado(s)`;
}

function renderBulkCategoryOptions() {
  const adminFilter = document.getElementById('product-category-filter-admin');
  const bulkSelect = document.getElementById('bulk-category-select');
  if (!adminFilter || !bulkSelect) return;
  const currentCategory = adminFilter.value || adminProductFilter.category || 'todos';
  const options = ['<option value="todos">Todas as categorias</option>'].concat(categories.map(cat => `<option value="${cat.slug}">${cat.nome}</option>`));
  adminFilter.innerHTML = options.join('');
  adminFilter.value = options.some(option => option.includes(`value="${currentCategory}"`)) ? currentCategory : 'todos';
  adminProductFilter.category = adminFilter.value;
  bulkSelect.innerHTML = '<option value="">Escolha a categoria para ação em lote</option>' + categories.map(cat => `<option value="${cat.slug}">${cat.nome}</option>`).join('');
}

function createRepeatableRow(container, values = {}, type = 'faq') {
  const row = document.createElement('div');
  row.className = 'rounded-2xl border border-black/10 p-4 space-y-3';
  if (type === 'how') {
    row.innerHTML = `<div class="grid md:grid-cols-3 gap-3"><input data-field="icon" placeholder="Ícone (ex: fas fa-heart)" class="w-full rounded-2xl border border-black/10 px-4 py-3" value="${values.icon || ''}"><input data-field="title" placeholder="Título" class="w-full rounded-2xl border border-black/10 px-4 py-3" value="${values.title || ''}"><button type="button" class="remove-repeat rounded-2xl border border-red-200 text-red-600 px-4 py-3 font-semibold">Remover</button></div><textarea data-field="text" rows="2" placeholder="Descrição" class="w-full rounded-2xl border border-black/10 px-4 py-3">${values.text || ''}</textarea>`;
  } else if (type === 'cta') {
    row.innerHTML = `<div class="flex gap-3"><input data-field="text" placeholder="Item do checklist" class="flex-1 rounded-2xl border border-black/10 px-4 py-3" value="${values.text || values || ''}"><button type="button" class="remove-repeat rounded-2xl border border-red-200 text-red-600 px-4 py-3 font-semibold">Remover</button></div>`;
  } else if (type === 'faq') {
    row.innerHTML = `<input data-field="question" placeholder="Pergunta" class="w-full rounded-2xl border border-black/10 px-4 py-3" value="${values.question || ''}"><div class="flex gap-3"><textarea data-field="answer" rows="3" placeholder="Resposta" class="flex-1 rounded-2xl border border-black/10 px-4 py-3">${values.answer || ''}</textarea><button type="button" class="remove-repeat rounded-2xl border border-red-200 text-red-600 px-4 py-3 font-semibold self-start">Remover</button></div>`;
  } else if (type === 'testimonial') {
    row.innerHTML = `<input data-field="image" placeholder="URL da imagem" class="w-full rounded-2xl border border-black/10 px-4 py-3" value="${values.image || ''}"><div class="flex gap-3"><textarea data-field="text" rows="3" placeholder="Texto do depoimento" class="flex-1 rounded-2xl border border-black/10 px-4 py-3">${values.text || ''}</textarea><button type="button" class="remove-repeat rounded-2xl border border-red-200 text-red-600 px-4 py-3 font-semibold self-start">Remover</button></div>`;
  }
  row.querySelector('.remove-repeat').addEventListener('click', () => row.remove());
  container.appendChild(row);
}

function fillHomeForm(data = null) {
  const home = data ? structuredClone(data) : structuredClone(DEFAULT_HOME);
  homeSettings = home;
  document.getElementById('home-hero-badge').value = home.heroBadge || '';
  document.getElementById('home-hero-image').value = home.heroImage || '';
  document.getElementById('home-hero-title').value = home.heroTitleHtml || '';
  document.getElementById('home-hero-description').value = home.heroDescription || '';
  document.getElementById('home-hero-card-title').value = home.heroCardTitle || '';
  document.getElementById('home-hero-card-subtitle').value = home.heroCardSubtitle || '';
  document.getElementById('home-catalog-title').value = home.catalogTitle || '';
  document.getElementById('home-catalog-description').value = home.catalogDescription || '';
  document.getElementById('home-catalogos-cta-title').value = home.catalogosCtaTitle || '';
  document.getElementById('home-catalogos-cta-text').value = home.catalogosCtaText || '';
  document.getElementById('home-catalogos-cta-label').value = home.catalogosCtaLabel || '';
  document.getElementById('home-card-notice-title').value = home.cardNoticeTitle || '';
  document.getElementById('home-card-notice-text').value = home.cardNoticeText || '';
  document.getElementById('home-card-details-label').value = home.cardDetailsLabel || '';
  document.getElementById('home-card-consult-label').value = home.cardConsultLabel || '';
  document.getElementById('home-how-badge').value = home.howBadge || '';
  document.getElementById('home-how-title').value = home.howTitle || '';
  document.getElementById('home-how-description').value = home.howDescription || '';
  document.getElementById('home-cta-badge').value = home.ctaBadge || '';
  document.getElementById('home-cta-title').value = home.ctaTitle || '';
  document.getElementById('home-cta-description').value = home.ctaDescription || '';
  document.getElementById('home-cta-card-title').value = home.ctaCardTitle || '';
  document.getElementById('home-faq-title').value = home.faqTitle || '';
  document.getElementById('home-testimonials-title').value = home.testimonialsTitle || '';
  document.getElementById('home-testimonials-description').value = home.testimonialsDescription || '';

  const map = [
    ['home-how-steps', home.howSteps || [], 'how'],
    ['home-cta-items', (home.ctaChecklist || []).map(text => ({ text })), 'cta'],
    ['home-faq-list', home.faqs || [], 'faq'],
    ['home-testimonials-list', home.testimonials || [], 'testimonial'],
  ];
  map.forEach(([id, items, type]) => {
    const container = document.getElementById(id);
    container.innerHTML = '';
    (items.length ? items : [{}]).forEach(item => createRepeatableRow(container, item, type));
  });
}

function collectRepeatableRows(containerId, type) {
  return Array.from(document.querySelectorAll(`#${containerId} > div`)).map(row => {
    if (type === 'how') return { icon: row.querySelector('[data-field="icon"]').value.trim() || 'fas fa-star', title: row.querySelector('[data-field="title"]').value.trim(), text: row.querySelector('[data-field="text"]').value.trim() };
    if (type === 'cta') return row.querySelector('[data-field="text"]').value.trim();
    if (type === 'faq') return { question: row.querySelector('[data-field="question"]').value.trim(), answer: row.querySelector('[data-field="answer"]').value.trim() };
    if (type === 'testimonial') return { image: normalizeImageUrl(row.querySelector('[data-field="image"]').value.trim()), text: row.querySelector('[data-field="text"]').value.trim() };
  }).filter(item => Array.isArray(item) ? item.length : Object.values(item).some(Boolean));
}

function updateMetrics() {
  els.metricProducts.textContent = String(products.length);
  els.metricCategories.textContent = String(categories.length);
  els.metricCatalogos.textContent = String(catalogos.length);
  els.metricUsers.textContent = String(users.length);
}

function renderDashboard() {
  updateMetrics();
  const latest = [...products].slice(0, 5);
  els.dashboardProductList.innerHTML = latest.length
    ? latest.map(p => `
        <article class="rounded-3xl border border-black/5 p-4 bg-brandBg">
          <div class="flex items-center justify-between gap-4">
            <div>
              <p class="font-semibold">${p.nome || 'Sem nome'}</p>
              <p class="text-xs text-black/55 mt-1">${(p.categories || []).join(', ') || 'Sem categoria'}</p>
            </div>
            <button class="rounded-2xl border border-black/10 px-3 py-2 text-sm font-semibold" onclick="editProduct('${p.id}')">Editar</button>
          </div>
        </article>
      `).join('')
    : '<p class="text-sm text-black/55">Nenhum produto recente para exibir.</p>';
}

const PLAN_OPTIONS = [
  { value: 'free', label: 'Free' },
  { value: 'essential', label: 'Essencial' },
  { value: 'professional', label: 'Profissional' },
  { value: 'premium', label: 'Premium' },
];

const ROLE_OPTIONS = [
  { value: 'user', label: 'Usuário' },
  { value: 'admin', label: 'Admin' },
  { value: 'super_admin', label: 'Super admin' },
];

const SUBSCRIPTION_STATUS_OPTIONS = [
  { value: 'active', label: 'Ativo' },
  { value: 'trial', label: 'Teste gratuito' },
  { value: 'paused', label: 'Pausado' },
  { value: 'frozen', label: 'Congelado' },
  { value: 'blocked', label: 'Bloqueado' },
  { value: 'cancelled', label: 'Cancelado' },
];

let gestaoUsersState = {
  search: '',
  plan: 'all',
  role: 'all',
  order: 'recent',
};

function normalizeUserPlan(user = {}) {
  const raw = String(user.plan || user.plano || 'free').toLowerCase();
  if (['essencial'].includes(raw)) return 'essential';
  if (['profissional', 'pro'].includes(raw)) return 'professional';
  if (['admin', 'super_admin', 'superadmin'].includes(raw)) return 'premium';
  return PLAN_OPTIONS.some(item => item.value === raw) ? raw : 'free';
}

function normalizeUserRole(user = {}) {
  const raw = String(user.role || user.papel || 'user').toLowerCase();
  if (user.superAdmin || user.isSuperAdmin || raw === 'superadmin') return 'super_admin';
  if (raw === 'admin') return 'admin';
  return 'user';
}

function normalizeSubscriptionStatus(user = {}) {
  const raw = String(user.subscriptionStatus || user.status || '').toLowerCase();
  if (user.blocked) return 'blocked';
  if (user.frozen) return 'frozen';
  if (raw) return raw;
  return 'active';
}

function getPlanLabel(plan = 'free') {
  return PLAN_OPTIONS.find(item => item.value === plan)?.label || 'Free';
}

function getRoleLabel(role = 'user') {
  return ROLE_OPTIONS.find(item => item.value === role)?.label || 'Usuário';
}

function getStatusLabel(status = 'active') {
  return SUBSCRIPTION_STATUS_OPTIONS.find(item => item.value === status)?.label || 'Ativo';
}

function getUserDisplayName(user = {}) {
  return user.displayName || user.name || user.nome || user.fullName || user.razaoSocial || user.businessName || user.email || user.id || 'Usuário sem nome';
}

function getUserEmail(user = {}) {
  return user.email || user.userEmail || user.login || user.ownerEmail || '';
}

function getUserPhone(user = {}) {
  return user.whatsapp || user.phone || user.telefone || user.customerPhone || user.celular || '';
}

function getUserBusiness(user = {}) {
  return user.companyName || user.businessName || user.nomeNegocio || user.negocio || user.brandName || '';
}

function getUserSortTime(user = {}) {
  const raw = user.updatedAt || user.createdAt || user.lastLoginAt || user.lastAccessAt || user.lastSeenAt || '';
  try {
    if (typeof raw?.toDate === 'function') return raw.toDate().getTime();
    const parsed = new Date(raw).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  } catch (_) {
    return 0;
  }
}

function getUserCreatedLabel(user = {}) {
  const raw = user.createdAt || user.updatedAt || user.lastLoginAt || user.lastAccessAt || user.lastSeenAt || '';
  if (!raw) return 'sem data';
  try {
    if (typeof raw?.toDate === 'function') return raw.toDate().toLocaleString('pt-BR');
    const parsed = new Date(raw);
    return Number.isFinite(parsed.getTime()) ? parsed.toLocaleString('pt-BR') : 'sem data';
  } catch (_) {
    return 'sem data';
  }
}

function getTrialLabel(user = {}) {
  if (!user.trialEndsAt) return '';
  try {
    const date = typeof user.trialEndsAt?.toDate === 'function' ? user.trialEndsAt.toDate() : new Date(user.trialEndsAt);
    return Number.isFinite(date.getTime()) ? date.toLocaleDateString('pt-BR') : '';
  } catch (_) {
    return '';
  }
}

function getUserSearchText(user = {}) {
  return [
    getUserDisplayName(user),
    getUserEmail(user),
    getUserPhone(user),
    getUserBusiness(user),
    normalizeUserPlan(user),
    normalizeUserRole(user),
    normalizeSubscriptionStatus(user),
    user.id,
    user.appId,
    user.appPath,
    user.adminNotes,
    user.notes,
  ].filter(Boolean).join(' ').toLowerCase();
}

function getFilteredGestaoUsers() {
  const search = String(gestaoUsersState.search || '').toLowerCase().trim();
  const plan = gestaoUsersState.plan || 'all';
  const role = gestaoUsersState.role || 'all';
  const order = gestaoUsersState.order || 'recent';

  let list = users.filter(user => {
    const matchesPlan = plan === 'all' || normalizeUserPlan(user) === plan;
    const matchesRole = role === 'all' || normalizeUserRole(user) === role;
    const matchesSearch = !search || getUserSearchText(user).includes(search);
    return matchesPlan && matchesRole && matchesSearch;
  });

  list = [...list].sort((a, b) => {
    if (order === 'oldest') return getUserSortTime(a) - getUserSortTime(b);
    if (order === 'name') return String(getUserDisplayName(a)).localeCompare(String(getUserDisplayName(b)), 'pt-BR');
    if (order === 'plan') return String(normalizeUserPlan(a)).localeCompare(String(normalizeUserPlan(b)), 'pt-BR');
    return getUserSortTime(b) - getUserSortTime(a);
  });

  return list;
}

function renderGestaoUserCounts() {
  const counts = users.reduce((acc, user) => {
    const plan = normalizeUserPlan(user);
    acc[plan] = (acc[plan] || 0) + 1;
    return acc;
  }, { free: 0, essential: 0, professional: 0, premium: 0 });

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value || 0);
  };

  setText('gestao-count-free', counts.free);
  setText('gestao-count-essential', counts.essential);
  setText('gestao-count-professional', counts.professional);
  setText('gestao-count-premium', counts.premium);
}

function renderGestaoUsers() {
  if (!els.gestaoUsersList) return;

  renderGestaoUserCounts();

  const list = getFilteredGestaoUsers();

  els.gestaoUsersList.innerHTML = list.length
    ? list.map(user => {
      const plan = normalizeUserPlan(user);
      const role = normalizeUserRole(user);
      const status = normalizeSubscriptionStatus(user);
      const email = getUserEmail(user);
      const phone = getUserPhone(user);
      const business = getUserBusiness(user);
      const trialLabel = getTrialLabel(user);
      return `
        <article class="rounded-3xl border border-black/5 p-5 bg-white shadow-soft">
          <div class="flex flex-col gap-4">
            <div class="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2 mb-2">
                  <p class="font-bold text-lg">${getUserDisplayName(user)}</p>
                  <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-brandBg border border-black/10 px-2.5 py-1">${getPlanLabel(plan)}</span>
                  <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${getRoleLabel(role)}</span>
                  <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-brandPrimary/10 text-brandPrimary border border-brandPrimary/20 px-2.5 py-1">${getStatusLabel(status)}</span>
                  ${user.appsCount === 0 ? '<span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200 px-2.5 py-1">Sem app</span>' : ''}
                </div>
                <div class="grid md:grid-cols-3 gap-2 text-sm text-black/60">
                  <p class="break-all"><strong>E-mail:</strong> ${email || 'sem e-mail salvo'}</p>
                  <p><strong>WhatsApp:</strong> ${phone || 'não informado'}</p>
                  <p><strong>Negócio:</strong> ${business || 'não informado'}</p>
                </div>
                <p class="text-xs text-black/45 mt-2">ID: ${user.id} • App: ${user.appId || 'sem app'} • Caminho: ${user.appPath || 'users'} • Atualizado/criado: ${getUserCreatedLabel(user)}</p>
                ${trialLabel ? `<p class="text-xs text-green-700 mt-1"><strong>Teste até:</strong> ${trialLabel}</p>` : ''}
              </div>

              <div class="grid sm:grid-cols-[180px,170px,170px] gap-3 items-center">
                <select class="rounded-2xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-brandPrimary" data-user-plan="${user.id}" data-user-app="${user.appId || ''}">
                  ${PLAN_OPTIONS.map(option => `<option value="${option.value}" ${option.value === plan ? 'selected' : ''}>${option.label}</option>`).join('')}
                </select>
                <select class="rounded-2xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-brandPrimary" data-user-role="${user.id}" data-user-app="${user.appId || ''}">
                  ${ROLE_OPTIONS.map(option => `<option value="${option.value}" ${option.value === role ? 'selected' : ''}>${option.label}</option>`).join('')}
                </select>
                <select class="rounded-2xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-brandPrimary" data-user-status="${user.id}" data-user-app="${user.appId || ''}">
                  ${SUBSCRIPTION_STATUS_OPTIONS.map(option => `<option value="${option.value}" ${option.value === status ? 'selected' : ''}>${option.label}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="grid xl:grid-cols-[1fr,160px,1.2fr] gap-3">
              <div class="grid grid-cols-3 gap-2">
                <button class="rounded-2xl border border-black/10 bg-white py-3 px-3 text-xs font-bold" data-trial-days="7" data-user-action="${user.id}" data-user-app="${user.appId || ''}">Teste 7 dias</button>
                <button class="rounded-2xl border border-black/10 bg-white py-3 px-3 text-xs font-bold" data-trial-days="14" data-user-action="${user.id}" data-user-app="${user.appId || ''}">Teste 14 dias</button>
                <button class="rounded-2xl border border-black/10 bg-white py-3 px-3 text-xs font-bold" data-trial-days="15" data-user-action="${user.id}" data-user-app="${user.appId || ''}">Teste 15 dias</button>
              </div>
              <input class="rounded-2xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-brandPrimary" data-user-discount="${user.id}" data-user-app="${user.appId || ''}" type="number" min="0" max="100" placeholder="Desconto %" value="${Number(user.discountPercent || 0)}" />
              <input class="rounded-2xl border border-black/10 px-4 py-3 text-sm outline-none focus:border-brandPrimary" data-user-notes="${user.id}" data-user-app="${user.appId || ''}" placeholder="Observação interna" value="${String(user.adminNotes || user.notes || '').replace(/"/g, '&quot;')}" />
            </div>

            <div class="flex flex-wrap justify-end gap-3">
              <button class="rounded-2xl border border-black/10 bg-white py-3 px-5 text-sm font-bold" data-user-details="${user.id}" data-user-app="${user.appId || ''}">Ver detalhes</button>
              <button class="rounded-2xl border border-black/10 bg-white py-3 px-5 text-sm font-bold" data-toggle-freeze="${user.id}" data-user-app="${user.appId || ''}">${user.frozen ? 'Descongelar' : 'Congelar'}</button>
              <button class="rounded-2xl border border-red-200 text-red-600 bg-white py-3 px-5 text-sm font-bold" data-toggle-block="${user.id}" data-user-app="${user.appId || ''}">${user.blocked ? 'Desbloquear' : 'Bloquear'}</button>
              <button class="rounded-2xl bg-brandPrimary text-white py-3 px-5 text-sm font-bold" data-save-user-plan="${user.id}" data-user-app="${user.appId || ''}">Salvar controles</button>
            </div>
          </div>
        </article>
      `;
    }).join('')
    : '<div class="rounded-3xl border border-black/5 bg-brandBg p-5"><p class="font-semibold mb-1">Nenhum usuário encontrado.</p><p class="text-sm text-black/60 leading-relaxed">Ajuste busca/filtros ou verifique se existem documentos em <strong>users</strong>. Usuários sem subcoleção apps devem aparecer como Free.</p></div>';
}

function getGestaoUserByAction(button, attrName) {
  const userId = button.getAttribute(attrName);
  const appId = button.getAttribute('data-user-app') || '';
  return users.find(user => user.id === userId && String(user.appId || '') === String(appId))
    || users.find(user => user.id === userId);
}

function getControlValue(selector, userId, appId = '') {
  return document.querySelector(`${selector}[data-user-app="${appId}"][data-user-plan="${userId}"], ${selector}[data-user-app="${appId}"][data-user-role="${userId}"], ${selector}[data-user-app="${appId}"][data-user-status="${userId}"], ${selector}[data-user-app="${appId}"][data-user-discount="${userId}"], ${selector}[data-user-app="${appId}"][data-user-notes="${userId}"]`)?.value;
}

function getUserAppDocRef(user = {}) {
  const targetAppId = user.appId || 'gestao';
  return doc(db, 'users', user.id, 'apps', targetAppId);
}

async function saveUserAdminControls(user, extra = {}) {
  const appId = user.appId || '';
  const plan = document.querySelector(`[data-user-plan="${user.id}"][data-user-app="${appId}"]`)?.value || normalizeUserPlan(user);
  const role = document.querySelector(`[data-user-role="${user.id}"][data-user-app="${appId}"]`)?.value || normalizeUserRole(user);
  const status = document.querySelector(`[data-user-status="${user.id}"][data-user-app="${appId}"]`)?.value || normalizeSubscriptionStatus(user);
  const discountPercent = Number(document.querySelector(`[data-user-discount="${user.id}"][data-user-app="${appId}"]`)?.value || 0);
  const adminNotes = document.querySelector(`[data-user-notes="${user.id}"][data-user-app="${appId}"]`)?.value || '';

  await setDoc(getUserAppDocRef(user), {
    plan,
    role,
    superAdmin: role === 'super_admin',
    subscriptionStatus: status,
    frozen: status === 'frozen' ? true : Boolean(extra.frozen ?? user.frozen ?? false),
    blocked: status === 'blocked' ? true : Boolean(extra.blocked ?? user.blocked ?? false),
    discountPercent: Number.isFinite(discountPercent) ? Math.max(0, Math.min(100, discountPercent)) : 0,
    adminNotes,
    updatedAt: serverTimestamp(),
    ...extra,
  }, { merge: true });
}

function formatUserDetails(user = {}) {
  const entries = Object.entries(user)
    .filter(([key, value]) => !['sourceCollection'].includes(key) && typeof value !== 'function')
    .map(([key, value]) => {
      let display = value;
      if (value && typeof value === 'object') {
        if (typeof value.toDate === 'function') display = value.toDate().toLocaleString('pt-BR');
        else display = JSON.stringify(value, null, 2);
      }
      return `
        <div class="rounded-2xl bg-brandBg border border-black/5 p-3">
          <p class="text-[10px] uppercase tracking-[0.18em] text-black/45 font-bold mb-1">${key}</p>
          <pre class="text-xs whitespace-pre-wrap break-all">${String(display ?? '')}</pre>
        </div>
      `;
    }).join('');

  return entries || '<p class="text-sm text-black/55">Nenhum detalhe adicional encontrado.</p>';
}

function openGestaoUserDetails(user = {}) {
  document.querySelector('#gestao-user-details-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'gestao-user-details-modal';
  modal.className = 'fixed inset-0 bg-black/40 z-[9999] flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="bg-white rounded-[2rem] shadow-2xl w-full max-w-5xl max-h-[88vh] overflow-hidden">
      <div class="p-6 border-b border-black/5 flex items-start justify-between gap-4">
        <div>
          <p class="text-xs uppercase tracking-[0.22em] text-brandGreen font-bold mb-2">Detalhes do usuário</p>
          <h3 class="font-serif text-3xl font-bold">${getUserDisplayName(user)}</h3>
          <p class="text-sm text-black/55 mt-1">${getUserEmail(user) || 'sem e-mail'} • ${getUserPhone(user) || 'sem WhatsApp'} • ${getPlanLabel(normalizeUserPlan(user))} • ${getRoleLabel(normalizeUserRole(user))}</p>
        </div>
        <button type="button" class="rounded-full border border-black/10 w-10 h-10 font-bold" data-close-user-modal>×</button>
      </div>
      <div class="p-6 overflow-auto max-h-[68vh] space-y-5">
        <form id="gestao-user-profile-form" class="rounded-[1.5rem] border border-black/5 bg-brandBg p-5">
          <p class="text-xs uppercase tracking-[0.22em] text-brandGreen font-bold mb-3">Dados cadastrais</p>
          <div class="grid md:grid-cols-2 gap-3">
            <label class="block">
              <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Nome</span>
              <input id="profile-displayName" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" value="${String(getUserDisplayName(user) || '').replace(/"/g, '&quot;')}" />
            </label>
            <label class="block">
              <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">E-mail</span>
              <input id="profile-email" type="email" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" value="${String(getUserEmail(user) || '').replace(/"/g, '&quot;')}" />
            </label>
            <label class="block">
              <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">WhatsApp</span>
              <input id="profile-whatsapp" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" value="${String(getUserPhone(user) || '').replace(/"/g, '&quot;')}" />
            </label>
            <label class="block">
              <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Negócio / Empresa</span>
              <input id="profile-businessName" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" value="${String(getUserBusiness(user) || '').replace(/"/g, '&quot;')}" />
            </label>
          </div>
          <div class="flex justify-end gap-3 mt-4">
            <button type="submit" class="rounded-2xl bg-brandPrimary text-white py-3 px-5 text-sm font-bold">Salvar dados cadastrais</button>
          </div>
        </form>

        <div>
          <p class="text-xs uppercase tracking-[0.22em] text-brandGreen font-bold mb-3">Todos os campos encontrados</p>
          <div class="grid md:grid-cols-2 gap-3">
            ${formatUserDetails(user)}
          </div>
        </div>
      </div>
    </div>
  `;

  modal.querySelector('#gestao-user-profile-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    try {
      await setDoc(doc(db, 'users', user.id), {
        displayName: document.getElementById('profile-displayName')?.value?.trim() || '',
        nome: document.getElementById('profile-displayName')?.value?.trim() || '',
        email: document.getElementById('profile-email')?.value?.trim() || '',
        whatsapp: document.getElementById('profile-whatsapp')?.value?.trim() || '',
        phone: document.getElementById('profile-whatsapp')?.value?.trim() || '',
        businessName: document.getElementById('profile-businessName')?.value?.trim() || '',
        updatedAt: serverTimestamp(),
        profileUpdatedByAdmin: true,
      }, { merge: true });

      showToast('Dados cadastrais atualizados.');
      modal.remove();
      await loadUsers();
    } catch (error) {
      console.error(error);
      showToast('Falha ao salvar dados cadastrais.', false);
    }
  });

  modal.querySelectorAll('[data-close-user-modal]').forEach(button => button.addEventListener('click', () => modal.remove()));
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.remove();
  });

  document.body.appendChild(modal);
}


function openManualGestaoUserModal() {
  document.querySelector('#manual-gestao-user-modal')?.remove();

  const modal = document.createElement('div');
  modal.id = 'manual-gestao-user-modal';
  modal.className = 'fixed inset-0 bg-black/40 z-[9999] flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="bg-white rounded-[2rem] shadow-2xl w-full max-w-3xl overflow-hidden">
      <div class="p-6 border-b border-black/5 flex items-start justify-between gap-4">
        <div>
          <p class="text-xs uppercase tracking-[0.22em] text-brandGreen font-bold mb-2">Cadastrar usuário antigo</p>
          <h3 class="font-serif text-3xl font-bold">Vincular usuário pelo UID (Authentication)</h3>
          <p class="text-sm text-black/55 mt-1">Use quando o usuário existe no Firebase Authentication, mas ainda não tem documento em users.</p>
        </div>
        <button type="button" class="rounded-full border border-black/10 w-10 h-10 font-bold" data-close-manual-user>×</button>
      </div>
      <form id="manual-gestao-user-form" class="p-6 space-y-4">
        <div class="grid md:grid-cols-2 gap-3">
          
<label class="block md:col-span-2">
  <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Colar linha do Authentication (opcional)</span>
  <input id="manual-user-paste" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary"
  placeholder="Cole aqui a linha (e-mail / UID) para tentar preencher automático" />
</label>

          <label class="block md:col-span-2">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">UID do Authentication</span>
            <input id="manual-user-uid" required class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" placeholder="Cole aqui o UID do usuário" />
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Nome</span>
            <input id="manual-user-name" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" placeholder="Nome do usuário" />
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">E-mail</span>
            <input id="manual-user-email" type="email" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" placeholder="email@exemplo.com" />
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">WhatsApp</span>
            <input id="manual-user-whatsapp" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" placeholder="81999999999" />
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Negócio</span>
            <input id="manual-user-business" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary" placeholder="Nome da empresa" />
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Plano inicial</span>
            <select id="manual-user-plan" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary">
              ${PLAN_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}
            </select>
          </label>
          <label class="block">
            <span class="block text-xs font-bold uppercase tracking-[0.16em] text-black/45 mb-2">Papel</span>
            <select id="manual-user-role" class="w-full rounded-2xl border border-black/10 px-4 py-3 outline-none focus:border-brandPrimary">
              ${ROLE_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="rounded-3xl bg-brandBg border border-black/5 p-4 text-sm text-black/60 leading-relaxed">
          O painel não consegue listar usuários diretamente do Firebase Authentication por segurança. Para usuários antigos, copie o UID no Firebase Authentication e cadastre aqui uma vez.
        </div>
        <div class="flex justify-end gap-3">
          <button type="button" class="rounded-2xl border border-black/10 bg-white py-3 px-5 text-sm font-bold" data-close-manual-user>Cancelar</button>
          <button type="submit" class="rounded-2xl bg-brandPrimary text-white py-3 px-5 text-sm font-bold">Criar vínculo</button>
        </div>
      </form>
    </div>
  `;

  modal.querySelectorAll('[data-close-manual-user]').forEach(button => button.addEventListener('click', () => modal.remove()));

  modal.querySelector('#manual-gestao-user-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    const uid = document.getElementById('manual-user-uid')?.value?.trim();
    if (!uid) return showToast('Informe o UID do usuário.', false);

    const displayName = document.getElementById('manual-user-name')?.value?.trim() || '';
    const email = document.getElementById('manual-user-email')?.value?.trim() || '';
    const whatsapp = document.getElementById('manual-user-whatsapp')?.value?.trim() || '';
    const businessName = document.getElementById('manual-user-business')?.value?.trim() || '';
    const plan = document.getElementById('manual-user-plan')?.value || 'free';
    const role = document.getElementById('manual-user-role')?.value || 'user';

    try {
      await setDoc(doc(db, 'users', uid), {
        displayName,
        nome: displayName,
        email,
        whatsapp,
        phone: whatsapp,
        businessName,
        createdManuallyByAdmin: true,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      await setDoc(doc(db, 'users', uid, 'apps', 'gestao'), {
        appId: 'gestao',
        plan,
        role,
        superAdmin: role === 'super_admin',
        subscriptionStatus: 'active',
        initialized: true,
        createdManuallyByAdmin: true,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      showToast('Usuário cadastrado e vinculado ao painel com sucesso.');
      modal.remove();
      await loadUsers();
    } catch (error) {
      console.error('Falha ao cadastrar usuário manualmente:', error);
      showToast(`Falha ao cadastrar: ${error?.message || error}`, false);
    }
  });

  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.remove();
  });

  document.body.appendChild(modal);
}


function renderProducts(filtered = null) {
  const data = Array.isArray(filtered) ? filtered : getFilteredProductsForAdmin();
  const list = [...data].sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
  els.productsList.innerHTML = list.length
    ? list.map(p => `
        <article class="rounded-3xl border border-black/5 p-4 bg-brandBg">
          <div class="flex items-start justify-between gap-4">
            <label class="inline-flex items-start gap-3 flex-1 cursor-pointer">
              <input type="checkbox" class="product-bulk-checkbox mt-1" data-id="${p.id}">
              <div class="flex-1">
                <div class="flex flex-wrap items-center gap-2 mb-2">
                  <p class="font-semibold">${p.nome || 'Sem nome'}</p>
                  ${p.featured ? '<span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-brandPrimary text-white px-2.5 py-1">Destaque</span>' : ''}
                  ${(p.categories || []).map(cat => `<span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${cat}</span>`).join('')}
                </div>
                <p class="text-sm text-black/60 mb-2">${p.desc || 'Sem descrição curta.'}</p>
                <p class="text-xs text-black/45">Slug: ${p.slug || '-'}</p>
              </div>
            </label>
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" class="rounded-2xl border border-black/10 px-3 py-2 text-sm font-semibold" onclick="editProduct('${p.id}')">Editar</button>
              <button type="button" class="rounded-2xl border border-black/10 px-3 py-2 text-sm font-semibold" onclick="duplicateProduct('${p.id}')">Duplicar</button>
              <button type="button" class="rounded-2xl border border-red-200 text-red-600 px-3 py-2 text-sm font-semibold" onclick="removeProduct('${p.id}')">Excluir</button>
            </div>
          </div>
        </article>
      `).join('')
    : '<p class="text-sm text-black/55">Nenhum produto encontrado.</p>';
  document.querySelectorAll('.product-bulk-checkbox').forEach(cb => cb.addEventListener('change', updateBulkSelectionCount));
  updateBulkSelectionCount();
  renderDashboard();
}

function renderCategories() {
  const list = [...categories].sort((a, b) => Number(a.order || 0) - Number(b.order || 0) || String(a.nome || '').localeCompare(String(a.nome || ''), 'pt-BR'));
  els.categoriesList.innerHTML = list.length
    ? list.map(cat => `
        <article class="rounded-3xl border border-black/5 p-4 bg-brandBg flex items-center justify-between gap-4">
          <div>
            <p class="font-semibold">${cat.nome || 'Sem nome'}</p>
            <p class="text-xs text-black/55 mt-1">Slug: ${cat.slug || '-'} • Ordem: ${Number(cat.order || 0)}</p>
          </div>
          <div class="flex gap-2">
            <button class="rounded-2xl border border-black/10 px-3 py-2 text-sm font-semibold" onclick="editCategory('${cat.id}')">Editar</button>
            <button class="rounded-2xl border border-red-200 text-red-600 px-3 py-2 text-sm font-semibold" onclick="removeCategory('${cat.id}')">Excluir</button>
          </div>
        </article>
      `).join('')
    : '<p class="text-sm text-black/55">Nenhuma categoria cadastrada.</p>';
  renderCategoryCheckboxes();
  renderBulkCategoryOptions();
  renderDashboard();
}

function renderCatalogos() {
  const list = document.getElementById('catalogos-list');
  if (!list) return;

  const search = (document.getElementById('catalogo-search')?.value || '').toLowerCase().trim();
  const filtered = catalogos
    .filter((item) => !search || `${item.nome || item.titulo || ''} ${item.categoria || ''} ${item.descricao || ''}`.toLowerCase().includes(search))
    .sort((a, b) => Number(b.featured || b.destaque || 0) - Number(a.featured || a.destaque || 0) || Number(a.order || 0) - Number(b.order || 0));

  list.innerHTML = filtered.length ? filtered.map((catalogo) => `
    <article class="rounded-3xl border border-black/5 bg-brandBg p-5">
      <div class="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 mb-2">
            <p class="font-bold text-lg">${catalogo.nome || catalogo.titulo || 'Catálogo sem nome'}</p>
            <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${catalogo.status || 'published'}</span>
            ${catalogo.featured || catalogo.destaque ? '<span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-brandPrimary text-white px-2.5 py-1">Destaque</span>' : ''}
          </div>
          <p class="text-sm text-black/55">${catalogo.categoria || 'Sem categoria'} · ordem ${Number(catalogo.order || 0)}</p>
          <p class="text-sm text-black/60 mt-2">${catalogo.descricao || 'Sem descrição.'}</p>
          <p class="text-xs text-black/40 mt-2">Slug: ${catalogo.slug || '-'}</p>
          <div class="flex flex-wrap gap-3 mt-3 text-xs font-bold">
            ${catalogo.pdf ? `<a href="${catalogo.pdf}" target="_blank" class="text-brandPrimary underline">Abrir PDF pronto</a>` : '<span class="text-black/35">Sem PDF pronto</span>'}
            ${catalogo.imagem ? `<a href="${catalogo.imagem}" target="_blank" class="text-brandPrimary underline">Ver imagem</a>` : ''}
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="rounded-2xl bg-white border border-black/10 px-4 py-2 font-bold" data-edit-catalogo="${catalogo.id}">Editar</button>
          <button type="button" class="rounded-2xl border border-red-200 text-red-600 px-4 py-2 font-bold" data-delete-catalogo="${catalogo.id}">Excluir</button>
        </div>
      </div>
    </article>
  `).join('') : '<p class="text-sm text-black/55">Nenhum catálogo encontrado.</p>';
}

function normalizeCampaignPhone(value = '') {
  return String(value || '').replace(/\D/g, '');
}

function getCampaignStatusLabel(status = 'draft') {
  const labels = {
    active: 'Ativa',
    draft: 'Rascunho',
    paused: 'Pausada',
    archived: 'Arquivada',
  };
  return labels[status] || 'Rascunho';
}

function fillCampaignForm(campaign = null) {
  document.getElementById('campaign-id').value = campaign?.id || '';
  document.getElementById('campaign-title').value = campaign?.title || '';
  document.getElementById('campaign-slug').value = campaign?.slug || '';
  document.getElementById('campaign-status').value = campaign?.status || 'active';
  document.getElementById('campaign-phone').value = campaign?.phone || '';
  document.getElementById('campaign-link').value = campaign?.link || '';
  document.getElementById('campaign-message').value = campaign?.message || '';
}

function getCampaignWhatsappUrl(campaign = {}) {
  const phone = normalizeCampaignPhone(campaign.phone || settings.whatsapp || '');
  const message = encodeURIComponent(campaign.message || '');
  return phone
    ? `https://wa.me/${phone}?text=${message}`
    : `https://wa.me/?text=${message}`;
}

function renderCampaigns(filtered = null) {
  if (!els.campaignsList) return;

  const statusFilter = document.getElementById('campaign-filter-status')?.value || 'all';
  const search = (document.getElementById('campaign-search')?.value || '').toLowerCase().trim();
  const data = Array.isArray(filtered) ? filtered : campaigns;

  const list = [...data]
    .filter(item => statusFilter === 'all' || item.status === statusFilter)
    .filter(item => !search || `${item.title || ''} ${item.slug || ''} ${item.message || ''}`.toLowerCase().includes(search))
    .sort((a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0) || String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR'));

  els.campaignsList.innerHTML = list.length
    ? list.map(item => `
      <article class="rounded-3xl border border-black/5 p-5 bg-brandBg">
        <div class="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap gap-2 items-center mb-2">
              <p class="font-bold text-lg">${item.title || 'Sem título'}</p>
              <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${getCampaignStatusLabel(item.status)}</span>
            </div>
            <p class="text-xs text-black/45 mb-2">Slug: ${item.slug || '-'}</p>
            <p class="text-sm text-black/65 whitespace-pre-wrap">${item.message || 'Sem mensagem.'}</p>
            ${item.link ? `<a class="inline-flex mt-3 text-sm font-bold text-brandPrimary underline" href="${item.link}" target="_blank">Abrir link de apoio</a>` : ''}
          </div>

          <div class="grid sm:grid-cols-2 xl:grid-cols-1 gap-2 min-w-[190px]">
            <button class="rounded-2xl bg-brandPrimary text-white py-3 px-4 text-sm font-bold" data-copy-campaign="${item.id}">Copiar mensagem</button>
            <button class="rounded-2xl bg-green-600 text-white py-3 px-4 text-sm font-bold" data-whatsapp-campaign="${item.id}">Abrir WhatsApp</button>
            <button class="rounded-2xl border border-black/10 bg-white py-3 px-4 text-sm font-bold" data-edit-campaign="${item.id}">Editar</button>
            <button class="rounded-2xl border border-black/10 bg-white py-3 px-4 text-sm font-bold" data-toggle-campaign="${item.id}">
              ${item.status === 'active' ? 'Pausar' : 'Ativar'}
            </button>
          </div>
        </div>
      </article>
    `).join('')
    : '<p class="text-sm text-black/55">Nenhuma campanha encontrada.</p>';
}

async function loadCampaigns() {
  try {
    const snap = await getDocs(query(collection(db, 'campaigns')));
    campaigns = [];
    snap.forEach(docSnap => {
      const data = docSnap.data() || {};
      campaigns.push({
        id: docSnap.id,
        title: data.title || data.titulo || '',
        slug: data.slug || slugify(data.title || data.titulo || docSnap.id),
        status: data.status || 'draft',
        phone: data.phone || data.whatsapp || '',
        link: data.link || data.url || '',
        message: data.message || data.mensagem || '',
        updatedAt: data.updatedAt || '',
        updatedAtMs: data.updatedAt?.toMillis?.() || 0,
      });
    });
  } catch (error) {
    console.warn('Falha ao carregar campanhas:', error);
    campaigns = [];
  }
  renderCampaigns();
}



function getGestaoQuoteStatuses() {
  const saved = Array.isArray(gestaoQuoteSettings.statuses) ? gestaoQuoteSettings.statuses : [];
  return saved.length ? saved : JSON.parse(JSON.stringify(DEFAULT_GESTAO_QUOTE_STATUSES));
}

function renderGestaoQuoteSettings() {
  if (!els.gestaoQuotesStatusList) return;
  const templates = { ...DEFAULT_GESTAO_QUOTE_TEMPLATES, ...(gestaoQuoteSettings.templates || {}) };
  if (els.gestaoQuoteWhatsappHeader) els.gestaoQuoteWhatsappHeader.value = templates.whatsappHeader || '';
  if (els.gestaoQuoteWhatsappFooter) els.gestaoQuoteWhatsappFooter.value = templates.whatsappFooter || '';
  if (els.gestaoQuoteWhatsappTemplate) els.gestaoQuoteWhatsappTemplate.value = templates.whatsappTemplate || '';
  if (els.gestaoQuotePdfSubtitle) els.gestaoQuotePdfSubtitle.value = templates.pdfSubtitle || '';
  if (els.gestaoQuotePdfFooter) els.gestaoQuotePdfFooter.value = templates.pdfFooter || '';
  const statuses = getGestaoQuoteStatuses();
  els.gestaoQuotesStatusList.innerHTML = statuses.map((status, index) => `
    <article class="rounded-3xl border border-black/5 bg-brandBg p-5" data-gestao-status-row="${index}">
      <div class="grid md:grid-cols-[160px,1fr,1fr] gap-3 mb-3">
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Código</span><input data-gestao-status-field="value" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" value="${status.value || ''}" placeholder="paid_100"></label>
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Nome no status</span><input data-gestao-status-field="label" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" value="${status.label || ''}" placeholder="Pago 100%"></label>
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Texto do botão</span><input data-gestao-status-field="button" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" value="${status.button || ''}" placeholder="Confirmar pagamento"></label>
      </div>
      <div class="grid md:grid-cols-2 gap-3 mb-3">
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Título do card</span><input data-gestao-status-field="title" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" value="${status.title || ''}"></label>
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Explicação no card</span><input data-gestao-status-field="text" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" value="${status.text || ''}"></label>
      </div>
      <div class="grid md:grid-cols-3 gap-3 mb-3">
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Grupo analítico</span><select data-gestao-status-field="analyticsGroup" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3">
          ${['open','sent','approved','paid','completed','lost'].map((group) => `<option value="${group}" ${String(status.analyticsGroup || status.group || 'open') === group ? 'selected' : ''}>${group}</option>`).join('')}
        </select></label>
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Conta como receita?</span><select data-gestao-status-field="countsAsRevenue" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3"><option value="false" ${status.countsAsRevenue === false ? 'selected' : ''}>Não</option><option value="true" ${status.countsAsRevenue === true ? 'selected' : ''}>Sim</option></select></label>
        <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Conta como concluído?</span><select data-gestao-status-field="countsAsCompleted" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3"><option value="false" ${status.countsAsCompleted === false ? 'selected' : ''}>Não</option><option value="true" ${status.countsAsCompleted === true ? 'selected' : ''}>Sim</option></select></label>
      </div>
      <label class="block"><span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Mensagem WhatsApp</span><textarea data-gestao-status-field="message" rows="5" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" placeholder="Use {cliente}, {produto} e {site}">${status.message || ''}</textarea></label>
      <div class="flex flex-wrap justify-between gap-3 mt-4">
        <p class="text-xs text-black/45">Variáveis: {cliente}, {produto}, {site}</p>
        <button type="button" class="rounded-2xl border border-red-200 text-red-600 px-4 py-2 text-sm font-bold" data-remove-gestao-status="${index}">Remover status</button>
      </div>
    </article>
  `).join('');
}

function collectGestaoQuoteSettingsFromForm() {
  const statuses = [...document.querySelectorAll('[data-gestao-status-row]')].map((row) => {
    const data = {};
    row.querySelectorAll('[data-gestao-status-field]').forEach((field) => {
      data[field.getAttribute('data-gestao-status-field')] = field.value || '';
    });
    const group = data.analyticsGroup || 'open';
    const boolOrDefault = (value, fallback) => value === 'true' ? true : value === 'false' ? false : fallback;
    return {
      value: slugify(data.value || data.label || 'status').replaceAll('-', '_'),
      label: data.label || 'Novo status',
      title: data.title || data.label || 'Novo status',
      text: data.text || '',
      button: data.button || 'Enviar mensagem',
      message: data.message || '',
      analyticsGroup: group,
      countsAsRevenue: boolOrDefault(data.countsAsRevenue, ['approved','paid','completed'].includes(group)),
      countsAsReceived: ['paid','completed'].includes(group),
      countsAsCompleted: boolOrDefault(data.countsAsCompleted, group === 'completed'),
      countsAsLost: group === 'lost',
      countsAsOpen: ['open','sent'].includes(group),
    };
  }).filter((status) => status.value && status.label);
  const templates = {
    whatsappHeader: els.gestaoQuoteWhatsappHeader?.value || '',
    whatsappFooter: els.gestaoQuoteWhatsappFooter?.value || '',
    whatsappTemplate: els.gestaoQuoteWhatsappTemplate?.value || '',
    pdfSubtitle: els.gestaoQuotePdfSubtitle?.value || '',
    pdfFooter: els.gestaoQuotePdfFooter?.value || '',
  };

  return { statuses, templates };
}

async function loadGestaoQuoteSettings() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'gestaoQuotes'));
    if (snap.exists()) {
      const data = snap.data() || {};
      gestaoQuoteSettings = {
        statuses: Array.isArray(data.statuses) && data.statuses.length
          ? data.statuses
          : JSON.parse(JSON.stringify(DEFAULT_GESTAO_QUOTE_STATUSES)),
        templates: { ...DEFAULT_GESTAO_QUOTE_TEMPLATES, ...(data.templates || {}) },
      };
    } else {
      gestaoQuoteSettings = {
        statuses: JSON.parse(JSON.stringify(DEFAULT_GESTAO_QUOTE_STATUSES)),
        templates: { ...DEFAULT_GESTAO_QUOTE_TEMPLATES },
      };
    }
  } catch (error) {
    console.warn('Falha ao carregar configurações de orçamentos do Gestão:', error);
    gestaoQuoteSettings = {
      statuses: JSON.parse(JSON.stringify(DEFAULT_GESTAO_QUOTE_STATUSES)),
      templates: { ...DEFAULT_GESTAO_QUOTE_TEMPLATES },
    };
  }
  renderGestaoQuoteSettings();
}

async function saveGestaoQuoteSettings() {
  const payload = collectGestaoQuoteSettingsFromForm();
  if (!payload.statuses.length) return showToast('Cadastre pelo menos um status.', false);
  await setDoc(doc(db, 'settings', 'gestaoQuotes'), { ...payload, updatedAt: serverTimestamp() }, { merge: true });
  gestaoQuoteSettings = payload;
  showToast('Configurações de orçamentos salvas.');
  renderGestaoQuoteSettings();
}


const QUOTE_TEMPLATE_TYPE_LABELS = {
  whatsapp: 'WhatsApp',
  pdf: 'PDF',
  campaign: 'Campanha',
  status: 'Status',
};

const QUOTE_TEMPLATE_CATEGORY_LABELS = {
  formal: 'Formal',
  premium: 'Premium',
  rapido: 'Rápido',
  delicado: 'Delicado',
  corporativo: 'Corporativo',
  cobranca: 'Cobrança',
  'pos-venda': 'Pós-venda',
  sazonal: 'Sazonal',
};


const QUOTE_TEMPLATE_PREVIEW_DATA = {
  cliente: 'Olá, Maria!',
  clienteLinha: '👤 *Cliente:* Maria\n',
  produto: 'Caixa Milk personalizada',
  itens: '🧾 *Itens do orçamento:*\n2x Caixa Milk personalizada — R$ 24,90\n1x Tag personalizada — R$ 8,00\n\n📦 *Quantidade total:* 3 unidade(s)\n',
  total: 'R$ 57,80',
  unitario: 'R$ 19,27',
  prazo: '3 a 5 dias úteis',
  incluso: '- Materiais premium\n- Design personalizado\n- Acabamento manual',
  observacoes: '\n📝 *Observações:*\nArte enviada para aprovação antes da produção.\n',
  empresa: 'Cabana Criativa',
  site: 'https://cabanacriativa.com.br',
  telefone: '(81) 99999-9999',
  pix: 'pix@empresa.com',
  instagram: '@cabanacriativa',
  status: 'Pago 100%',
  cabecalho: '✨ *ORÇAMENTO PERSONALIZADO* ✨',
  rodape: '_Para confirmar seu pedido, responda esta mensagem!_',
  desconto: '',
  ajuste: '',
};

function applyTemplatePreviewVariables(content = '') {
  return String(content || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(QUOTE_TEMPLATE_PREVIEW_DATA, key)
      ? QUOTE_TEMPLATE_PREVIEW_DATA[key]
      : match
  ));
}

function getTemplateVariables(content = '') {
  const matches = String(content || '').match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return [...new Set(matches)];
}

function updateQuoteTemplatePreview() {
  const content = document.getElementById('quote-template-content')?.value || '';
  const preview = document.getElementById('quote-template-preview');
  const vars = document.getElementById('quote-template-vars');

  if (preview) {
    preview.textContent = applyTemplatePreviewVariables(content) || 'Digite o conteúdo do template para visualizar aqui.';
  }

  if (vars) {
    const variables = getTemplateVariables(content);
    vars.innerHTML = variables.length
      ? variables.map((item) => `<span class="rounded-full bg-white border border-black/10 px-3 py-1 font-bold text-black/55">${item}</span>`).join('')
      : '<span class="text-black/45">Nenhuma variável detectada.</span>';
  }
}

async function copyQuoteTemplatePreview() {
  const content = document.getElementById('quote-template-preview')?.textContent || '';
  try {
    await navigator.clipboard.writeText(content);
    showToast('Preview copiado.');
  } catch (_) {
    showToast('Não foi possível copiar o preview automaticamente.', false);
  }
}


function getQuoteTemplateFormData() {
  return {
    id: document.getElementById('quote-template-id')?.value || '',
    name: document.getElementById('quote-template-name')?.value?.trim() || '',
    type: document.getElementById('quote-template-type')?.value || 'whatsapp',
    category: document.getElementById('quote-template-category')?.value || 'formal',
    status: document.getElementById('quote-template-status')?.value || 'active',
    order: Number(document.getElementById('quote-template-order')?.value || 0),
    isDefault: Boolean(document.getElementById('quote-template-default')?.checked),
    content: document.getElementById('quote-template-content')?.value || '',
  };
}

function fillQuoteTemplateForm(template = null) {
  document.getElementById('quote-template-id').value = template?.id || '';
  document.getElementById('quote-template-name').value = template?.name || '';
  document.getElementById('quote-template-type').value = template?.type || 'whatsapp';
  document.getElementById('quote-template-category').value = template?.category || 'formal';
  document.getElementById('quote-template-status').value = template?.status || 'active';
  document.getElementById('quote-template-order').value = Number(template?.order || 0);
  document.getElementById('quote-template-default').checked = Boolean(template?.isDefault);
  document.getElementById('quote-template-content').value = template?.content || '';
  updateQuoteTemplatePreview();
}

function renderQuoteTemplates() {
  if (!els.quoteTemplatesList) return;

  const search = (document.getElementById('quote-template-search')?.value || '').toLowerCase().trim();
  const type = document.getElementById('quote-template-filter-type')?.value || 'all';
  const status = document.getElementById('quote-template-filter-status')?.value || 'all';

  const list = [...quoteTemplates]
    .filter((item) => type === 'all' || item.type === type)
    .filter((item) => status === 'all' || item.status === status)
    .filter((item) => !search || `${item.name || ''} ${item.category || ''} ${item.content || ''}`.toLowerCase().includes(search))
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));

  els.quoteTemplatesList.innerHTML = list.length
    ? list.map((item) => `
      <article class="rounded-3xl border border-black/5 bg-brandBg p-5">
        <div class="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <p class="font-bold text-lg">${item.name || 'Sem nome'}</p>
              <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${QUOTE_TEMPLATE_TYPE_LABELS[item.type] || item.type || '-'}</span>
              <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${QUOTE_TEMPLATE_CATEGORY_LABELS[item.category] || item.category || '-'}</span>
              ${item.isDefault ? '<span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-brandPrimary text-white px-2.5 py-1">Padrão</span>' : ''}
              <span class="text-[10px] uppercase tracking-[0.18em] rounded-full bg-white border border-black/10 px-2.5 py-1">${item.status || 'active'}</span>
            </div>
            <p class="text-sm text-black/60 whitespace-pre-wrap line-clamp-4">${item.content || 'Sem conteúdo.'}</p>
          </div>

          <div class="grid sm:grid-cols-2 xl:grid-cols-1 gap-2 min-w-[180px]">
            <button class="rounded-2xl bg-brandPrimary text-white py-3 px-4 text-sm font-bold" data-edit-quote-template="${item.id}">Editar</button>
            <button class="rounded-2xl border border-black/10 bg-white py-3 px-4 text-sm font-bold" data-duplicate-quote-template="${item.id}">Duplicar</button>
            <button class="rounded-2xl border border-black/10 bg-white py-3 px-4 text-sm font-bold" data-toggle-quote-template="${item.id}">
              ${item.status === 'active' ? 'Pausar' : 'Ativar'}
            </button>
          </div>
        </div>
      </article>
    `).join('')
    : '<p class="text-sm text-black/55">Nenhum template encontrado.</p>';
}

async function loadQuoteTemplates() {
  try {
    const snap = await getDocs(query(collection(db, 'quoteTemplates')));
    quoteTemplates = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      quoteTemplates.push({
        id: docSnap.id,
        name: data.name || data.nome || '',
        type: data.type || 'whatsapp',
        category: data.category || 'formal',
        status: data.status || 'active',
        content: data.content || data.text || '',
        isDefault: Boolean(data.isDefault),
        order: Number(data.order || 0),
        updatedAt: data.updatedAt || '',
        updatedAtMs: data.updatedAt?.toMillis?.() || 0,
      });
    });
  } catch (error) {
    console.warn('Falha ao carregar templates:', error);
    quoteTemplates = [];
  }
  renderQuoteTemplates();
}

async function saveQuoteTemplate(event) {
  event.preventDefault();

  const payload = getQuoteTemplateFormData();
  if (!payload.name || !payload.content) {
    showToast('Informe nome e conteúdo do template.', false);
    return;
  }

  if (payload.isDefault) {
    const sameTypeDefaults = quoteTemplates.filter((item) => item.type === payload.type && item.isDefault && item.id !== payload.id);
    await Promise.all(sameTypeDefaults.map((item) => updateDoc(doc(db, 'quoteTemplates', item.id), {
      isDefault: false,
      updatedAt: serverTimestamp(),
    })));
  }

  if (payload.id) {
    await updateDoc(doc(db, 'quoteTemplates', payload.id), {
      name: payload.name,
      type: payload.type,
      category: payload.category,
      status: payload.status,
      content: payload.content,
      isDefault: payload.isDefault,
      order: payload.order,
      updatedAt: serverTimestamp(),
    });
    showToast('Template atualizado.');
  } else {
    await addDoc(collection(db, 'quoteTemplates'), {
      name: payload.name,
      type: payload.type,
      category: payload.category,
      status: payload.status,
      content: payload.content,
      isDefault: payload.isDefault,
      order: payload.order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    showToast('Template criado.');
  }

  fillQuoteTemplateForm();
  await loadQuoteTemplates();
}



let catalogGlobalSettings = {
  title: 'Catálogos Online',
  subtitle: '',
  mainButtonText: 'Ver catálogos online',
  mainButtonLink: '#catalogos',
  backButtonText: 'Voltar ao site',
  backButtonLink: '/',
  whatsappButtonText: 'WhatsApp',
  whatsapp: '5581999999999',
  whatsappLink: '',
  whatsappMessage: 'Olá! Vim pelo catálogo online.',
  itemWhatsappMessage: 'Olá! Tenho interesse neste item do catálogo {catalogo}.\n\n*Item:* {item}\n{descricao}\n{valor}\n\nVer item no catálogo:\n{link}\n\nPode me informar disponibilidade e orçamento?',
  featuredPulse: true,
  footerCta: '',
};

async function loadCatalogGlobalSettings() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'catalogPage'));
    if (snap.exists()) {
      catalogGlobalSettings = { ...catalogGlobalSettings, ...(snap.data() || {}) };
    }
  } catch (error) {
    console.warn('Falha ao carregar configurações globais do catálogo:', error);
  }

  const setValue = (id, value = '') => {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  };

  setValue('catalog-page-title', catalogGlobalSettings.title);
  setValue('catalog-page-subtitle', catalogGlobalSettings.subtitle);
  setValue('catalog-main-button-text', catalogGlobalSettings.mainButtonText);
  setValue('catalog-main-button-link', catalogGlobalSettings.mainButtonLink);
  setValue('catalog-back-button-text', catalogGlobalSettings.backButtonText);
  setValue('catalog-back-button-link', catalogGlobalSettings.backButtonLink);
  setValue('catalog-whatsapp-button-text', catalogGlobalSettings.whatsappButtonText);
  setValue('catalog-whatsapp-number', catalogGlobalSettings.whatsapp);
  setValue('catalog-whatsapp-link', catalogGlobalSettings.whatsappLink);
  setValue('catalog-whatsapp-message', catalogGlobalSettings.whatsappMessage);
  setValue('catalog-item-whatsapp-message', catalogGlobalSettings.itemWhatsappMessage);
  setValue('catalog-footer-cta', catalogGlobalSettings.footerCta);

  const pulse = document.getElementById('catalog-featured-pulse');
  if (pulse) pulse.checked = Boolean(catalogGlobalSettings.featuredPulse);
}

async function saveCatalogGlobalSettings() {
  const payload = {
    title: document.getElementById('catalog-page-title')?.value || '',
    subtitle: document.getElementById('catalog-page-subtitle')?.value || '',
    mainButtonText: document.getElementById('catalog-main-button-text')?.value || '',
    mainButtonLink: document.getElementById('catalog-main-button-link')?.value || '#catalogos',
    backButtonText: document.getElementById('catalog-back-button-text')?.value || 'Voltar ao site',
    backButtonLink: document.getElementById('catalog-back-button-link')?.value || '/',
    whatsappButtonText: document.getElementById('catalog-whatsapp-button-text')?.value || 'WhatsApp',
    whatsapp: document.getElementById('catalog-whatsapp-number')?.value || '',
    whatsappLink: document.getElementById('catalog-whatsapp-link')?.value || '',
    whatsappMessage: document.getElementById('catalog-whatsapp-message')?.value || '',
    itemWhatsappMessage: document.getElementById('catalog-item-whatsapp-message')?.value || '',
    featuredPulse: Boolean(document.getElementById('catalog-featured-pulse')?.checked),
    footerCta: document.getElementById('catalog-footer-cta')?.value || '',
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'settings', 'catalogPage'), payload, { merge: true });
  catalogGlobalSettings = { ...catalogGlobalSettings, ...payload };
  showToast('Configurações globais dos catálogos salvas.');
}

async function loadProducts() {
  const snap = await getDocs(query(collection(db, 'produtos')));
  products = [];
  snap.forEach(docSnap => {
    const data = docSnap.data() || {};
    const normalizedImages = Array.isArray(data.images) ? data.images.map(normalizeImageUrl).filter(Boolean) : (data.imagem ? [normalizeImageUrl(data.imagem)] : []);
    products.push({
      id: docSnap.id,
      ...data,
      nome: data.nome || data.name || '',
      desc: data.desc || data.description || '',
      slug: data.slug || slugify(data.nome || data.name || docSnap.id),
      images: normalizedImages,
      categories: Array.isArray(data.categories) ? data.categories : [],
      status: data.status || 'published',
      featured: Boolean(data.featured),
      order: Number(data.order || 0),
      cover: normalizeImageUrl(data.cover || normalizedImages[0] || ''),
    });
  });
  renderProducts();
}

async function loadCategories() {
  const snap = await getDocs(query(collection(db, 'categorias')));
  categories = [];
  snap.forEach(docSnap => {
    const data = docSnap.data() || {};
    categories.push({
      id: docSnap.id,
      nome: data.nome || data.label || data.name || '',
      slug: data.slug || slugify(data.nome || data.label || data.name || docSnap.id),
      order: Number(data.order || 0),
    });
  });
  renderCategories();
}


function openCatalogoModal(catalogo = null) {
  const modal = document.getElementById('catalogo-modal');
  if (!modal) return;

  fillCatalogoForm(catalogo || null);
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeCatalogoModal() {
  const modal = document.getElementById('catalogo-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  document.body.style.overflow = '';
}



function normalizeCatalogImageUrl(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/i\.imgur\.com\/[A-Za-z0-9]+$/i.test(raw)) return `${raw}.jpg`;
  if (/imgur\.com\/[A-Za-z0-9]+$/i.test(raw) && !raw.includes('i.imgur.com')) {
    const id = raw.split('/').pop();
    return `https://i.imgur.com/${id}.jpg`;
  }
  return raw;
}

function renderCatalogPageRows(pages = []) {
  const list = document.getElementById('catalog-pages-list');
  if (!list) return;

  const safePages = Array.isArray(pages) ? pages : [];
  if (!safePages.length) {
    list.innerHTML = '<p class="text-sm text-black/45 bg-white rounded-2xl border border-black/10 p-4">Nenhuma página adicionada ainda.</p>';
    return;
  }

  list.innerHTML = safePages.map((page, index) => `
    <article class="rounded-3xl bg-white border border-black/10 p-4" data-catalog-page-row="${index}">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div>
          <p class="font-bold">Página ${index + 1}</p>
          <p class="text-xs text-black/45">Imagem, descrição e valor desta página/item.</p>
        </div>
        <button type="button" class="rounded-2xl border border-red-200 text-red-600 px-3 py-2 text-xs font-bold" data-remove-catalog-page="${index}">Remover</button>
      </div>

      <div class="grid lg:grid-cols-2 gap-3">
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Imagem/link da página</span>
          <input data-catalog-page-field="image" value="${page.image || page.imagem || ''}" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" placeholder="https://...">
        </label>
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Título</span>
          <input data-catalog-page-field="title" value="${page.title || page.titulo || ''}" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" placeholder="Ex: Kit Mimos Dia das Mães">
        </label>
      </div>

      <div class="grid lg:grid-cols-[1fr,160px,140px,150px] gap-3 mt-3">
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Descrição</span>
          <input data-catalog-page-field="description" value="${page.description || page.descricao || ''}" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" placeholder="Detalhes desta página/item">
        </label>
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Preço/valor</span>
          <input data-catalog-page-field="price" type="number" step="0.01" value="${Number(page.price || page.preco || 0) || ''}" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3" placeholder="0,00">
        </label>
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Ordem</span>
          <input data-catalog-page-field="order" type="number" value="${Number(page.order || page.ordem || index + 1)}" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3">
        </label>
        <label class="block">
          <span class="text-xs uppercase tracking-[0.18em] text-black/45 font-bold">Status</span>
          <select data-catalog-page-field="status" class="mt-2 w-full rounded-2xl border border-black/10 px-4 py-3">
            <option value="active" ${(page.status || 'active') === 'active' ? 'selected' : ''}>Ativa</option>
            <option value="inactive" ${page.status === 'inactive' ? 'selected' : ''}>Inativa</option>
          </select>
        </label>
      </div>
    </article>
  `).join('');
}

function collectCatalogPagesFromForm() {
  return [...document.querySelectorAll('[data-catalog-page-row]')].map((row, index) => {
    const get = (field) => row.querySelector(`[data-catalog-page-field="${field}"]`)?.value || '';
    return {
      image: normalizeCatalogImageUrl(get('image')),
      title: get('title').trim(),
      description: get('description').trim(),
      price: Number(get('price') || 0),
      order: Number(get('order') || index + 1),
      status: get('status') || 'active',
      slug: slugify(get('title') || `pagina-${index + 1}`),
    };
  }).filter((page) => page.image || page.title || page.description);
}

function addCatalogPageRow(page = {}) {
  const current = collectCatalogPagesFromForm();
  current.push({
    image: page.image || '',
    title: page.title || '',
    description: page.description || '',
    price: Number(page.price || 0),
    order: current.length + 1,
    status: 'active',
  });
  renderCatalogPageRows(current);
}


function getCatalogoFormPayload() {
  const nome = document.getElementById('catalogo-nome')?.value?.trim() || '';
  const slug = document.getElementById('catalogo-slug')?.value?.trim() || slugify(nome);
  return {
    nome,
    slug,
    titulo: nome,
    categoria: document.getElementById('catalogo-categoria')?.value?.trim() || '',
    descricao: document.getElementById('catalogo-descricao')?.value?.trim() || '',
    pdf: document.getElementById('catalogo-hide-pdf')?.checked ? '' : (document.getElementById('catalogo-pdf')?.value?.trim() || ''),
    imagem: normalizeCatalogImageUrl(document.getElementById('catalogo-imagem')?.value || ''),
    botaoTexto: document.getElementById('catalogo-botao')?.value?.trim() || 'Ver catálogo online',
    whatsapp: document.getElementById('catalogo-whatsapp')?.value?.trim() || '',
    msgWhatsapp: document.getElementById('catalogo-msg')?.value?.trim() || '',
    status: document.getElementById('catalogo-status')?.value || 'published',
    order: Number(document.getElementById('catalogo-order')?.value || 0),
    featured: Boolean(document.getElementById('catalogo-featured')?.checked),
    pages: collectCatalogPagesFromForm(),
  };
}


async function loadCatalogos() {
  const snap = await getDocs(query(collection(db, 'catalogos')));
  catalogos = [];
  snap.forEach(docSnap => {
    const data = docSnap.data() || {};
    const nome = data.nome || data.titulo || data.name || '';
    catalogos.push({
      id: docSnap.id,
      nome,
      titulo: data.titulo || nome,
      slug: data.slug || slugify(nome || data.name || docSnap.id),
      descricao: data.descricao || data.description || data.desc || '',
      categoria: data.categoria || data.category || data.campanha || '',
      pdf: data.pdf || data.pdfUrl || data.linkPdf || '',
      imagem: normalizeCatalogImageUrl(data.imagem || data.image || data.cover || data.capa || ''),
      botaoTexto: data.botaoTexto || data.buttonText || 'Ver catálogo online',
      whatsapp: data.whatsapp || data.whatsappNumber || '',
      msgWhatsapp: data.msgWhatsapp || data.whatsappMessage || data.whatsappMsg || '',
      status: data.status || 'published',
      order: Number(data.order || data.ordem || 0),
      featured: Boolean(data.featured || data.destaque),
      pages: Array.isArray(data.pages) ? data.pages : (Array.isArray(data.paginas) ? data.paginas : []),
    });
  });
  renderCatalogos();
}


async function loadUsers() {
  const loaded = [];
  const errors = [];

  try {
    const usersSnap = await getDocs(query(collection(db, 'users')));

    for (const userDoc of usersSnap.docs) {
      const userData = userDoc.data() || {};
      let apps = [];

      try {
        const appsSnap = await getDocs(collection(db, 'users', userDoc.id, 'apps'));
        appsSnap.forEach(appDoc => {
          apps.push({
            appId: appDoc.id,
            ...(appDoc.data() || {}),
          });
        });
      } catch (error) {
        console.warn(`Falha ao ler apps de ${userDoc.id}:`, error);
        errors.push(`users/${userDoc.id}/apps: ${error?.message || error}`);
      }

      if (!apps.length) {
        loaded.push({
          id: userDoc.id,
          sourceCollection: 'users',
          appId: '',
          appPath: `users/${userDoc.id}`,
          ...userData,
          plan: userData.plan || userData.plano || 'free',
          role: userData.role || '',
          superAdmin: Boolean(userData.superAdmin || userData.isSuperAdmin),
          appsCount: 0,
        });
        continue;
      }

      apps.forEach(appInfo => {
        loaded.push({
          id: userDoc.id,
          sourceCollection: 'users',
          appId: appInfo.appId,
          appPath: `users/${userDoc.id}/apps/${appInfo.appId}`,
          ...userData,
          ...appInfo,
          plan: appInfo.plan || appInfo.plano || userData.plan || userData.plano || 'free',
          role: appInfo.role || userData.role || '',
          superAdmin: Boolean(appInfo.superAdmin || appInfo.isSuperAdmin || userData.superAdmin || userData.isSuperAdmin),
          appsCount: apps.length,
        });
      });
    }
  } catch (error) {
    console.warn('Falha ao ler coleção users:', error);
    errors.push(`users: ${error?.message || error}`);
  }

  users = loaded;

  renderDashboard();
  renderGestaoUsers();

  if (!users.length && errors.length && els.gestaoUsersList) {
    els.gestaoUsersList.innerHTML = `
      <div class="rounded-3xl border border-red-200 bg-red-50 p-5 text-red-700">
        <p class="font-bold mb-2">Nenhum usuário carregado.</p>
        <p class="text-sm leading-relaxed">O painel tentou ler <strong>users</strong> e a subcoleção <strong>users/{id}/apps</strong>, mas encontrou erro ou nenhum documento.</p>
        <pre class="text-xs whitespace-pre-wrap mt-3">${errors.join('\n')}</pre>
      </div>
    `;
  }
}
async function loadSettings() {
  const snap = await getDoc(doc(db, 'settings', 'site'));
  settings = snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } : { ...DEFAULT_SETTINGS };
  settings.whatsapp = normalizeWhatsAppNumber(settings.whatsapp || '');
  settings.instagram = String(settings.instagram || '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').replace(/\/+$/, '');
  settings.channel = String(settings.channel || '').replace(/^https?:\/\/whatsapp\.com\/channel\//i, '').replace(/^https?:\/\/chat\.whatsapp\.com\//i, '').replace(/^https?:\/\/whatsapp\.com\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  settings.whatsappGroup = String(settings.whatsappGroup || '').replace(/^https?:\/\/chat\.whatsapp\.com\//i, '').replace(/^https?:\/\/whatsapp\.com\/channel\//i, '').replace(/^https?:\/\/whatsapp\.com\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  settings.siteUrl = String(settings.siteUrl || '').replace(/^https?:\/\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  document.getElementById('setting-whatsapp').value = settings.whatsapp || '';
  document.getElementById('setting-instagram').value = settings.instagram || '';
  document.getElementById('setting-channel').value = settings.channel || '';
  document.getElementById('setting-siteurl').value = settings.siteUrl || '';
  const catalogosUrlInput = document.getElementById('setting-catalogos-url');
  if (catalogosUrlInput) catalogosUrlInput.value = settings.catalogosUrl || 'https://cabanacriativa.com.br/catalogos';
  const whatsappGroupInput = document.getElementById('setting-whatsapp-group');
  if (whatsappGroupInput) whatsappGroupInput.value = settings.whatsappGroup || '';
  document.getElementById('setting-defaultmsg').value = settings.defaultMsg || '';
  document.getElementById('setting-hero-primary-label').value = settings.heroPrimaryLabel || '';
  document.getElementById('setting-hero-secondary-label').value = settings.heroSecondaryLabel || '';
  document.getElementById('setting-section-whatsapp-label').value = settings.sectionWhatsappLabel || '';
  document.getElementById('setting-hero-secondary-msg').value = settings.heroSecondaryMsg || '';
  document.getElementById('setting-product-msg-template').value = settings.productMsgTemplate || '';
}

async function loadHomeSettings() {
  const snap = await getDoc(doc(db, 'settings', 'home'));
  homeSettings = snap.exists() ? { ...structuredClone(DEFAULT_HOME), ...snap.data() } : structuredClone(DEFAULT_HOME);
  fillHomeForm(homeSettings);
}

async function syncCategoriesFromProducts() {
  const bySlug = new Map(categories.map(cat => [cat.slug, cat]));
  const discovered = new Map();

  products.forEach(product => {
    (product.categories || []).forEach((slug) => {
      if (!slug) return;
      if (bySlug.has(slug)) return;
      if (!discovered.has(slug)) {
        discovered.set(slug, {
          nome: slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
          slug,
          order: categories.length + discovered.size + 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  });

  if (!discovered.size) {
    showToast('Nenhuma nova categoria foi encontrada nos produtos.');
    return;
  }

  for (const data of discovered.values()) {
    await addDoc(collection(db, 'categorias'), data);
  }
  await loadCategories();
  await touchSiteVersion();
  showToast(`${discovered.size} categoria(s) sincronizada(s).`);
}

function buildBackupSnapshot() {
  return {
    exportedAt: new Date().toISOString(),
    produtos: products,
    categorias: categories,
    catalogos,
    configuracoesSite: settings,
    configuracoesHome: homeSettings,
  };
}

async function importBackupSnapshot(snapshot) {
  const produtos = Array.isArray(snapshot?.produtos) ? snapshot.produtos : [];
  const categoriasSnap = Array.isArray(snapshot?.categorias) ? snapshot.categorias : [];
  const catalogosSnap = Array.isArray(snapshot?.catalogos) ? snapshot.catalogos : (Array.isArray(snapshot?.materiais) ? snapshot.materiais : []);
  const configuracoesSite = snapshot?.configuracoesSite || {};
  const configuracoesHome = snapshot?.configuracoesHome || {};

  const deleteCollectionDocs = async (name) => {
    const snap = await getDocs(collection(db, name));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach(docSnap => batch.delete(doc(db, name, docSnap.id)));
    await batch.commit();
  };

  await deleteCollectionDocs('produtos');
  await deleteCollectionDocs('categorias');
  await deleteCollectionDocs('catalogos');

  for (const product of produtos) {
    const normalizedImages = Array.isArray(product.images) ? product.images.map(normalizeImageUrl).filter(Boolean) : [];
    await addDoc(collection(db, 'produtos'), {
      nome: product.nome || product.name || '',
      slug: product.slug || slugify(product.nome || product.name || 'produto'),
      desc: product.desc || product.description || '',
      categories: Array.isArray(product.categories) ? product.categories : [],
      images: normalizedImages,
      imagem: normalizeImageUrl(product.imagem || normalizedImages[0] || ''),
      status: product.status || 'published',
      order: Number(product.order || 0),
      featured: Boolean(product.featured),
      cover: normalizeImageUrl(product.cover || product.imagem || normalizedImages[0] || ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const category of categoriasSnap) {
    await addDoc(collection(db, 'categorias'), {
      nome: category.nome || category.label || category.name || '',
      slug: category.slug || slugify(category.nome || category.label || category.name || 'categoria'),
      order: Number(category.order || 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const catalogo of catalogosSnap) {
    await addDoc(collection(db, 'catalogos'), {
      nome: catalogo.nome || catalogo.name || '',
      slug: catalogo.slug || slugify(catalogo.nome || catalogo.name || 'catalogo'),
      descricao: catalogo.descricao || catalogo.description || catalogo.desc || '',
      categoria: catalogo.categoria || catalogo.category || '',
      pdf: catalogo.pdf || catalogo.pdfUrl || '',
      imagem: normalizeImageUrl(catalogo.imagem || catalogo.image || catalogo.cover || ''),
      botaoTexto: catalogo.botaoTexto || catalogo.buttonText || 'Ver catálogo',
      msgWhatsapp: catalogo.msgWhatsapp || catalogo.whatsappMessage || '',
      status: catalogo.status || 'published',
      order: Number(catalogo.order || 0),
      featured: Boolean(catalogo.featured),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await setDoc(doc(db, 'settings', 'site'), {
    ...DEFAULT_SETTINGS,
    ...configuracoesSite,
    updatedAt: serverTimestamp(),
  }, { merge: true });

  await setDoc(doc(db, 'settings', 'home'), {
    ...structuredClone(DEFAULT_HOME),
    ...configuracoesHome,
    updatedAt: serverTimestamp(),
  }, { merge: true });

  await refreshAll();
}

async function refreshAll() {
  await Promise.all([loadProducts(), loadCategories(), loadCatalogos(), loadUsers(), loadSettings(), loadHomeSettings(), loadGestaoQuoteSettings(), loadQuoteTemplates(), loadCatalogGlobalSettings()]);
  renderCategoryCheckboxes();
  renderBulkCategoryOptions();
  updateQuoteTemplatePreview();
}


async function saveCatalogoFromModal(event) {
  event.preventDefault();

  const id = document.getElementById('catalogo-id')?.value || '';
  const payload = getCatalogoFormPayload();
  if (!payload.nome) {
    showToast('Informe o nome do catálogo.', false);
    return;
  }

  if (id) {
    await updateDoc(doc(db, 'catalogos', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    showToast('Catálogo atualizado.');
  } else {
    await addDoc(collection(db, 'catalogos'), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    showToast('Catálogo criado.');
  }

  closeCatalogoModal();
  await loadCatalogos();
}

async function deleteCatalogoById(id) {
  if (!id) return;
  if (!window.confirm('Excluir este catálogo?')) return;
  await deleteDoc(doc(db, 'catalogos', id));
  showToast('Catálogo excluído.');
  closeCatalogoModal();
  await loadCatalogos();
}

document.getElementById('new-product-btn').addEventListener('click', () => fillProductForm());
document.getElementById('new-category-btn').addEventListener('click', () => fillCategoryForm());
document.getElementById('new-catalogo-btn')?.addEventListener('click', () => openCatalogoModal());
document.getElementById('new-campaign-btn')?.addEventListener('click', () => fillCampaignForm());
document.getElementById('new-quote-template-btn')?.addEventListener('click', () => fillQuoteTemplateForm());
document.getElementById('quote-template-form')?.addEventListener('submit', saveQuoteTemplate);
document.getElementById('quote-template-content')?.addEventListener('input', updateQuoteTemplatePreview);
document.getElementById('quote-template-name')?.addEventListener('input', updateQuoteTemplatePreview);
document.getElementById('quote-template-type')?.addEventListener('change', updateQuoteTemplatePreview);
document.getElementById('copy-quote-template-preview')?.addEventListener('click', copyQuoteTemplatePreview);
els.gestaoQuotesSave?.addEventListener('click', saveGestaoQuoteSettings);
els.gestaoQuotesAddStatus?.addEventListener('click', () => {
  gestaoQuoteSettings.statuses = getGestaoQuoteStatuses();
  gestaoQuoteSettings.statuses.push({ value: `custom_${Date.now()}`, analyticsGroup: 'open', countsAsOpen: true, countsAsRevenue: false, countsAsReceived: false, countsAsCompleted: false, countsAsLost: false, label: 'Novo status', title: 'Novo status', text: '', button: 'Enviar mensagem', message: '{{saudacao}} Confirmamos o cancelamento do pedido/orçamento *{{titulo}}*. Caso queira retomar futuramente ou solicitar uma nova versão, estamos à disposição. Você também pode ver outras opções em {{linkCatalogo}}.' });
  renderGestaoQuoteSettings();
});
document.getElementById('add-image-line-btn').addEventListener('click', () => addImageField(''));
['quote-template-search', 'quote-template-filter-type', 'quote-template-filter-status'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', renderQuoteTemplates);
  document.getElementById(id)?.addEventListener('change', renderQuoteTemplates);
});

// CRUD principal do painel: produtos, categorias e catálogos.
// Sem estes listeners, o formulário faz submit normal, recarrega a página e nada é gravado no Firestore.
document.getElementById('product-name')?.addEventListener('input', (event) => {
  const id = document.getElementById('product-id')?.value?.trim();
  const slugInput = document.getElementById('product-slug');
  if (!id && slugInput) slugInput.value = slugify(event.target.value);
});

document.getElementById('category-name')?.addEventListener('input', (event) => {
  const id = document.getElementById('category-id')?.value?.trim();
  const slugInput = document.getElementById('category-slug');
  if (!id && slugInput) slugInput.value = slugify(event.target.value);
});

document.getElementById('catalogo-nome')?.addEventListener('input', (event) => {
  const id = document.getElementById('catalogo-id')?.value?.trim();
  const slugInput = document.getElementById('catalogo-slug');
  if (!id && slugInput) slugInput.value = slugify(event.target.value);
});

function escapeAttr(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeHtml(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function openProductEditModal(product) {
  const existing = document.getElementById('product-edit-modal');
  if (existing) existing.remove();

  const selectedCategories = Array.isArray(product.categories) ? product.categories : [];
  const imageText = (Array.isArray(product.images) && product.images.length ? product.images : (product.imagem ? [product.imagem] : [])).join('\n');
  const categoryHtml = categories.length
    ? categories.map(cat => `
      <label class="inline-flex items-center gap-2 rounded-2xl border border-black/10 px-3 py-2.5 bg-white text-sm">
        <input class="edit-product-category" type="checkbox" value="${escapeAttr(cat.slug)}" ${selectedCategories.includes(cat.slug) ? 'checked' : ''}>
        <span>${escapeHtml(cat.nome)}</span>
      </label>
    `).join('')
    : '<p class="text-sm text-black/50">Nenhuma categoria cadastrada.</p>';

  const modal = document.createElement('div');
  modal.id = 'product-edit-modal';
  modal.className = 'fixed inset-0 z-[100] bg-black/50 p-4 overflow-y-auto';
  modal.innerHTML = `
    <div class="min-h-full flex items-center justify-center">
      <div class="w-full max-w-4xl rounded-[2rem] bg-white shadow-2xl border border-black/10 overflow-hidden">
        <div class="flex items-start justify-between gap-4 p-6 border-b border-black/5 bg-brandBg">
          <div>
            <p class="text-xs uppercase tracking-[0.22em] text-brandPrimary font-bold mb-1">Editar produto</p>
            <h2 class="font-serif text-3xl font-bold">${escapeHtml(product.nome || 'Produto')}</h2>
            <p class="text-sm text-black/55 mt-1">Altere os dados abaixo e salve sem sair da lista.</p>
          </div>
          <button type="button" id="close-product-edit-modal" class="rounded-full w-10 h-10 bg-white border border-black/10 font-bold">×</button>
        </div>
        <form id="product-edit-modal-form" class="p-6 space-y-5">
          <div class="grid md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-semibold mb-2">Nome do produto</label>
              <input id="edit-product-name" required class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary" value="${escapeAttr(product.nome)}">
            </div>
            <div>
              <label class="block text-sm font-semibold mb-2">Slug</label>
              <input id="edit-product-slug" required class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary" value="${escapeAttr(product.slug)}">
            </div>
          </div>
          <div>
            <label class="block text-sm font-semibold mb-2">Descrição curta</label>
            <textarea id="edit-product-desc" rows="4" class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary">${escapeHtml(product.desc)}</textarea>
          </div>
          <div>
            <label class="block text-sm font-semibold mb-2">Imagens — uma URL por linha</label>
            <textarea id="edit-product-images" rows="5" class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary">${escapeHtml(imageText)}</textarea>
          </div>
          <div>
            <label class="block text-sm font-semibold mb-2">Capa principal do produto</label>
            <input id="edit-product-cover" class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary" value="${escapeAttr(product.cover)}">
          </div>
          <div>
            <label class="block text-sm font-semibold mb-2">Categorias</label>
            <div class="grid sm:grid-cols-2 md:grid-cols-3 gap-2">${categoryHtml}</div>
          </div>
          <div class="grid md:grid-cols-3 gap-4">
            <div>
              <label class="block text-sm font-semibold mb-2">Status</label>
              <select id="edit-product-status" class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary">
                <option value="published" ${product.status === 'published' ? 'selected' : ''}>Publicado</option>
                <option value="hidden" ${product.status === 'hidden' ? 'selected' : ''}>Oculto</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold mb-2">Ordem manual</label>
              <input id="edit-product-order" type="number" step="1" class="w-full rounded-2xl border border-black/10 px-4 py-3.5 outline-none focus:border-brandPrimary" value="${Number(product.order || 0)}">
            </div>
            <label class="inline-flex items-center gap-2 text-sm font-semibold pt-8">
              <input id="edit-product-featured" type="checkbox" ${product.featured ? 'checked' : ''}>
              Produto em destaque
            </label>
          </div>
          <div class="flex flex-col sm:flex-row justify-end gap-3 pt-2">
            <button type="button" id="cancel-product-edit-modal" class="rounded-2xl border border-black/10 px-6 py-3 font-bold">Cancelar</button>
            <button type="submit" class="rounded-2xl bg-brandPrimary text-white px-6 py-3 font-bold">Salvar alterações</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => modal.remove();
  modal.querySelector('#close-product-edit-modal')?.addEventListener('click', close);
  modal.querySelector('#cancel-product-edit-modal')?.addEventListener('click', close);
  modal.addEventListener('click', (event) => { if (event.target === modal) close(); });
  modal.querySelector('#edit-product-name')?.addEventListener('input', (event) => {
    const slugInput = modal.querySelector('#edit-product-slug');
    if (slugInput && !slugInput.dataset.manual) slugInput.value = slugify(event.target.value);
  });
  modal.querySelector('#edit-product-slug')?.addEventListener('input', (event) => { event.target.dataset.manual = 'true'; });
  modal.querySelector('#product-edit-modal-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const images = String(modal.querySelector('#edit-product-images')?.value || '')
      .split(/\n+/)
      .map(value => normalizeImageUrl(value.trim()))
      .filter(Boolean);
    const cover = normalizeImageUrl(modal.querySelector('#edit-product-cover')?.value?.trim() || images[0] || '');
    const payload = {
      nome: modal.querySelector('#edit-product-name')?.value?.trim() || '',
      slug: slugify(modal.querySelector('#edit-product-slug')?.value?.trim() || modal.querySelector('#edit-product-name')?.value?.trim() || product.nome),
      desc: modal.querySelector('#edit-product-desc')?.value?.trim() || '',
      categories: Array.from(modal.querySelectorAll('.edit-product-category:checked')).map(input => input.value),
      images,
      imagem: images[0] || cover || '',
      cover,
      status: modal.querySelector('#edit-product-status')?.value || 'published',
      order: Number(modal.querySelector('#edit-product-order')?.value || 0),
      featured: Boolean(modal.querySelector('#edit-product-featured')?.checked),
      updatedAt: serverTimestamp(),
    };
    if (!payload.nome) return showToast('Informe o nome do produto.', false);
    try {
      await updateDoc(doc(db, 'produtos', product.id), payload);
      showToast('Produto atualizado com sucesso.');
      close();
      await loadProducts();
      await touchSiteVersion();
    } catch (error) {
      console.error(error);
      showToast(`Falha ao atualizar produto: ${error?.message || error}`, false);
    }
  });

  document.body.appendChild(modal);
}


document.getElementById('delete-quote-template-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('quote-template-id')?.value;
  if (!id) {
    fillQuoteTemplateForm();
    return;
  }
  if (!window.confirm('Excluir este template?')) return;
  await deleteDoc(doc(db, 'quoteTemplates', id));
  fillQuoteTemplateForm();
  showToast('Template excluído.');
  await loadQuoteTemplates();
});

document.getElementById('product-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = document.getElementById('product-id')?.value?.trim();
  const nome = document.getElementById('product-name')?.value?.trim() || '';
  if (!nome) return showToast('Informe o nome do produto.', false);

  const images = getImageValues().map(normalizeImageUrl).filter(Boolean);
  const cover = normalizeImageUrl(document.getElementById('product-cover')?.value?.trim() || images[0] || '');
  const payload = {
    nome,
    slug: slugify(document.getElementById('product-slug')?.value?.trim() || nome),
    desc: document.getElementById('product-desc')?.value?.trim() || '',
    categories: getSelectedCategories(),
    images,
    imagem: images[0] || cover || '',
    cover,
    status: document.getElementById('product-status')?.value || 'published',
    order: Number(document.getElementById('product-order')?.value || 0),
    featured: Boolean(document.getElementById('product-featured')?.checked),
    updatedAt: serverTimestamp(),
  };

  try {
    if (id) {
      await updateDoc(doc(db, 'produtos', id), payload);
      showToast('Produto atualizado com sucesso.');
    } else {
      await addDoc(collection(db, 'produtos'), { ...payload, createdAt: serverTimestamp() });
      showToast('Produto criado com sucesso.');
    }

    fillProductForm();
    await loadProducts();
    await touchSiteVersion();
    setActiveTab('products');
  } catch (error) {
    console.error(error);
    showToast(`Falha ao salvar produto: ${error?.message || error}`, false);
  }
});

window.editProduct = function(id) {
  const product = products.find(p => p.id === id);
  if (!product) return showToast('Produto não encontrado.', false);
  openProductEditModal(product);
};

window.removeProduct = async function(id) {
  const product = products.find(p => p.id === id);
  if (!product) return showToast('Produto não encontrado.', false);
  if (!confirm(`Excluir "${product.nome}"?`)) return;

  try {
    await deleteDoc(doc(db, 'produtos', id));
    showToast('Produto excluído.');
    fillProductForm();
    await loadProducts();
    await touchSiteVersion();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao excluir produto: ${error?.message || error}`, false);
  }
};

document.getElementById('duplicate-product-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('product-id')?.value?.trim();
  if (!id) return showToast('Selecione um produto para duplicar.', false);
  const current = products.find(p => p.id === id);
  if (!current) return showToast('Produto não encontrado.', false);

  const images = Array.isArray(current.images) ? current.images : [];
  const payload = {
    nome: `${current.nome} (Cópia)`,
    slug: slugify(`${current.slug || current.nome}-copia-${Date.now()}`),
    desc: current.desc || '',
    categories: Array.isArray(current.categories) ? current.categories : [],
    images,
    imagem: images[0] || current.imagem || '',
    cover: current.cover || images[0] || current.imagem || '',
    status: current.status || 'published',
    order: Number(current.order || 0),
    featured: Boolean(current.featured),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, 'produtos'), payload);
    showToast('Produto duplicado com sucesso.');
    await loadProducts();
    await touchSiteVersion();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao duplicar produto: ${error?.message || error}`, false);
  }
});

window.duplicateProduct = async function(id) {
  const current = products.find(p => p.id === id);
  if (!current) return showToast('Produto não encontrado.', false);

  const images = Array.isArray(current.images) ? current.images : [];
  const payload = {
    nome: `${current.nome || 'Produto'} (Cópia)`,
    slug: slugify(`${current.slug || current.nome || 'produto'}-copia-${Date.now()}`),
    desc: current.desc || '',
    categories: Array.isArray(current.categories) ? current.categories : [],
    images,
    imagem: images[0] || current.imagem || '',
    cover: current.cover || images[0] || current.imagem || '',
    status: current.status || 'published',
    order: Number(current.order || 0),
    featured: Boolean(current.featured),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, 'produtos'), payload);
    showToast('Produto duplicado com sucesso.');
    await loadProducts();
    await touchSiteVersion();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao duplicar produto: ${error?.message || error}`, false);
  }
};

document.getElementById('delete-product-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('product-id')?.value?.trim();
  if (!id) return showToast('Selecione um produto para excluir.', false);
  await window.removeProduct(id);
});

document.getElementById('product-search')?.addEventListener('input', () => {
  renderProductsWithCurrentFilter();
});

document.getElementById('category-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = document.getElementById('category-id')?.value?.trim();
  const nome = document.getElementById('category-name')?.value?.trim() || '';
  if (!nome) return showToast('Informe o nome da categoria.', false);

  const payload = {
    nome,
    slug: slugify(document.getElementById('category-slug')?.value?.trim() || nome),
    order: Number(document.getElementById('category-order')?.value || 0),
    updatedAt: serverTimestamp(),
  };

  try {
    if (id) {
      await updateDoc(doc(db, 'categorias', id), payload);
      showToast('Categoria atualizada com sucesso.');
    } else {
      await addDoc(collection(db, 'categorias'), { ...payload, createdAt: serverTimestamp() });
      showToast('Categoria criada com sucesso.');
    }

    fillCategoryForm();
    await loadCategories();
    await touchSiteVersion();
    setActiveTab('categories');
  } catch (error) {
    console.error(error);
    showToast(`Falha ao salvar categoria: ${error?.message || error}`, false);
  }
});

window.editCategory = function(id) {
  const category = categories.find(c => c.id === id);
  if (!category) return showToast('Categoria não encontrada.', false);
  fillCategoryForm(category);
  setActiveTab('categories');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.removeCategory = async function(id) {
  const category = categories.find(c => c.id === id);
  if (!category) return showToast('Categoria não encontrada.', false);
  if (!confirm(`Excluir a categoria "${category.nome}"?`)) return;

  try {
    await deleteDoc(doc(db, 'categorias', id));
    showToast('Categoria excluída.');
    fillCategoryForm();
    await loadCategories();
    await touchSiteVersion();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao excluir categoria: ${error?.message || error}`, false);
  }
};

document.getElementById('delete-category-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('category-id')?.value?.trim();
  if (!id) return showToast('Selecione uma categoria para excluir.', false);
  await window.removeCategory(id);
});

document.getElementById('seed-default-categories-btn')?.addEventListener('click', async () => {
  if (!confirm('Criar as categorias padrão que ainda não existirem?')) return;
  const existing = new Set(categories.map(c => c.slug));
  let created = 0;

  try {
    for (const item of DEFAULT_CATEGORIES) {
      if (existing.has(item.slug)) continue;
      await addDoc(collection(db, 'categorias'), { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      created++;
    }
    await loadCategories();
    await touchSiteVersion();
    showToast(created ? `${created} categoria(s) padrão criada(s).` : 'As categorias padrão já existem.');
  } catch (error) {
    console.error(error);
    showToast(`Falha ao criar categorias padrão: ${error?.message || error}`, false);
  }
});

document.getElementById('catalogo-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = document.getElementById('catalogo-id')?.value?.trim();
  const nome = document.getElementById('catalogo-nome')?.value?.trim() || '';
  if (!nome) return showToast('Informe o nome do catálogo.', false);

  const payload = {
    nome,
    slug: slugify(document.getElementById('catalogo-slug')?.value?.trim() || nome),
    descricao: document.getElementById('catalogo-descricao')?.value?.trim() || '',
    categoria: document.getElementById('catalogo-categoria')?.value?.trim() || '',
    pdf: document.getElementById('catalogo-pdf')?.value?.trim() || '',
    imagem: normalizeImageUrl(document.getElementById('catalogo-imagem')?.value?.trim() || ''),
    botaoTexto: document.getElementById('catalogo-botaoTexto')?.value?.trim() || 'Ver catálogo',
    msgWhatsapp: document.getElementById('catalogo-msgWhatsapp')?.value?.trim() || '',
    status: document.getElementById('catalogo-status')?.value || 'published',
    order: Number(document.getElementById('catalogo-order')?.value || 0),
    featured: Boolean(document.getElementById('catalogo-featured')?.checked),
    updatedAt: serverTimestamp(),
  };

  try {
    if (id) {
      await updateDoc(doc(db, 'catalogos', id), payload);
      showToast('Catálogo atualizado com sucesso.');
    } else {
      await addDoc(collection(db, 'catalogos'), { ...payload, createdAt: serverTimestamp() });
      showToast('Catálogo criado com sucesso.');
    }

    fillCatalogoForm();
    await loadCatalogos();
    await touchSiteVersion();
    setActiveTab('catalogos');
  } catch (error) {
    console.error(error);
    showToast(`Falha ao salvar catálogo: ${error?.message || error}`, false);
  }
});

window.editCatalogo = function(id) {
  const catalogo = catalogos.find(c => c.id === id);
  if (!catalogo) return showToast('Catálogo não encontrado.', false);
  fillCatalogoForm(catalogo);
  setActiveTab('catalogos');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.removeCatalogo = async function(id) {
  const catalogo = catalogos.find(c => c.id === id);
  if (!catalogo) return showToast('Catálogo não encontrado.', false);
  if (!confirm(`Excluir o catálogo "${catalogo.nome}"?`)) return;

  try {
    await deleteDoc(doc(db, 'catalogos', id));
    showToast('Catálogo excluído.');
    fillCatalogoForm();
    await loadCatalogos();
    await touchSiteVersion();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao excluir catálogo: ${error?.message || error}`, false);
  }
};

document.getElementById('delete-catalogo-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('catalogo-id')?.value?.trim();
  if (!id) return showToast('Selecione um catálogo para excluir.', false);
  await window.removeCatalogo(id);
});

document.getElementById('catalogo-search')?.addEventListener('input', () => {
  const term = document.getElementById('catalogo-search')?.value?.toLowerCase().trim() || '';
  const filtered = catalogos.filter(item => {
    const haystack = `${item.nome || ''} ${item.descricao || ''} ${item.categoria || ''}`.toLowerCase();
    return !term || haystack.includes(term);
  });
  renderCatalogos(filtered);
});

document.getElementById('new-gestao-user-btn')?.addEventListener('click', () => {
  openManualGestaoUserModal();
});

document.getElementById('refresh-users-btn')?.addEventListener('click', async () => {
  await loadUsers();
  showToast('Usuários atualizados.');
});

document.getElementById('gestao-user-search')?.addEventListener('input', (event) => {
  gestaoUsersState.search = event.target.value || '';
  renderGestaoUsers();
});

document.getElementById('gestao-plan-filter')?.addEventListener('change', (event) => {
  gestaoUsersState.plan = event.target.value || 'all';
  renderGestaoUsers();
});

document.getElementById('gestao-role-filter')?.addEventListener('change', (event) => {
  gestaoUsersState.role = event.target.value || 'all';
  renderGestaoUsers();
});

document.getElementById('gestao-user-order')?.addEventListener('change', (event) => {
  gestaoUsersState.order = event.target.value || 'recent';
  renderGestaoUsers();
});

document.addEventListener('click', async (event) => {
  const detailsButton = event.target.closest('[data-user-details]');
  if (detailsButton) {
    const targetUser = getGestaoUserByAction(detailsButton, 'data-user-details');
    if (!targetUser) return showToast('Usuário não encontrado.', false);
    openGestaoUserDetails(targetUser);
    return;
  }

  const trialButton = event.target.closest('[data-trial-days]');
  if (trialButton) {
    const targetUser = getGestaoUserByAction(trialButton, 'data-user-action');
    if (!targetUser) return showToast('Usuário não encontrado.', false);
    const days = Number(trialButton.getAttribute('data-trial-days') || 7);
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + days);
    await saveUserAdminControls(targetUser, {
      subscriptionStatus: 'trial',
      trialDays: days,
      trialEndsAt: trialEndsAt.toISOString(),
      blocked: false,
      frozen: false,
      lastAdminAction: `trial_${days}_days`,
    });
    showToast(`Teste gratuito de ${days} dias liberado.`);
    await loadUsers();
    return;
  }

  const freezeButton = event.target.closest('[data-toggle-freeze]');
  if (freezeButton) {
    const targetUser = getGestaoUserByAction(freezeButton, 'data-toggle-freeze');
    if (!targetUser) return showToast('Usuário não encontrado.', false);
    const nextFrozen = !Boolean(targetUser.frozen);
    await saveUserAdminControls(targetUser, {
      frozen: nextFrozen,
      blocked: false,
      subscriptionStatus: nextFrozen ? 'frozen' : 'active',
      lastAdminAction: nextFrozen ? 'freeze' : 'unfreeze',
    });
    showToast(nextFrozen ? 'Plano congelado.' : 'Plano descongelado.');
    await loadUsers();
    return;
  }

  const blockButton = event.target.closest('[data-toggle-block]');
  if (blockButton) {
    const targetUser = getGestaoUserByAction(blockButton, 'data-toggle-block');
    if (!targetUser) return showToast('Usuário não encontrado.', false);
    const nextBlocked = !Boolean(targetUser.blocked);
    await saveUserAdminControls(targetUser, {
      blocked: nextBlocked,
      frozen: false,
      subscriptionStatus: nextBlocked ? 'blocked' : 'active',
      lastAdminAction: nextBlocked ? 'block' : 'unblock',
    });
    showToast(nextBlocked ? 'Acesso bloqueado.' : 'Acesso desbloqueado.');
    await loadUsers();
    return;
  }

  const button = event.target.closest('[data-save-user-plan]');
  if (!button) return;

  const targetUser = getGestaoUserByAction(button, 'data-save-user-plan');
  if (!targetUser) {
    showToast('Usuário não encontrado.', false);
    return;
  }

  if (!confirm(`Salvar controles administrativos de "${getUserDisplayName(targetUser)}"?`)) return;

  try {
    await saveUserAdminControls(targetUser, { lastAdminAction: 'manual_save' });
    showToast('Controles atualizados com sucesso.');
    await loadUsers();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao salvar controles: ${error?.message || error}`, false);
  }
});




document.addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit-quote-template]');
  if (editButton) {
    const item = quoteTemplates.find((template) => template.id === editButton.getAttribute('data-edit-quote-template'));
    if (item) fillQuoteTemplateForm(item);
    return;
  }

  const duplicateButton = event.target.closest('[data-duplicate-quote-template]');
  if (duplicateButton) {
    const item = quoteTemplates.find((template) => template.id === duplicateButton.getAttribute('data-duplicate-quote-template'));
    if (!item) return;
    await addDoc(collection(db, 'quoteTemplates'), {
      ...item,
      name: `${item.name || 'Template'} (cópia)`,
      isDefault: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    showToast('Template duplicado.');
    await loadQuoteTemplates();
    return;
  }

  const toggleButton = event.target.closest('[data-toggle-quote-template]');
  if (toggleButton) {
    const item = quoteTemplates.find((template) => template.id === toggleButton.getAttribute('data-toggle-quote-template'));
    if (!item) return;
    await updateDoc(doc(db, 'quoteTemplates', item.id), {
      status: item.status === 'active' ? 'paused' : 'active',
      updatedAt: serverTimestamp(),
    });
    showToast(item.status === 'active' ? 'Template pausado.' : 'Template ativado.');
    await loadQuoteTemplates();
  }
});

document.addEventListener('click', (event) => {
  const removeButton = event.target.closest('[data-remove-gestao-status]');
  if (!removeButton) return;
  const index = Number(removeButton.getAttribute('data-remove-gestao-status'));
  gestaoQuoteSettings.statuses = getGestaoQuoteStatuses().filter((_, itemIndex) => itemIndex !== index);
  renderGestaoQuoteSettings();
});

document.getElementById('campaign-title')?.addEventListener('input', (event) => {
  const slugInput = document.getElementById('campaign-slug');
  if (!document.getElementById('campaign-id')?.value && slugInput) slugInput.value = slugify(event.target.value);
});

document.getElementById('campaign-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = document.getElementById('campaign-id')?.value?.trim();
  const title = document.getElementById('campaign-title')?.value?.trim() || '';
  const payload = {
    title,
    slug: slugify(document.getElementById('campaign-slug')?.value?.trim() || title),
    status: document.getElementById('campaign-status')?.value || 'draft',
    phone: normalizeCampaignPhone(document.getElementById('campaign-phone')?.value || ''),
    link: document.getElementById('campaign-link')?.value?.trim() || '',
    message: document.getElementById('campaign-message')?.value || '',
    updatedAt: serverTimestamp(),
  };

  try {
    if (id) {
      await updateDoc(doc(db, 'campaigns', id), payload);
      showToast('Campanha atualizada.');
    } else {
      payload.createdAt = serverTimestamp();
      await addDoc(collection(db, 'campaigns'), payload);
      showToast('Campanha criada.');
    }

    fillCampaignForm();
    await loadCampaigns();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao salvar campanha: ${error?.message || error}`, false);
  }
});

document.getElementById('delete-campaign-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('campaign-id')?.value?.trim();
  if (!id) return showToast('Selecione uma campanha para excluir.', false);
  if (!confirm('Excluir esta campanha?')) return;

  try {
    await deleteDoc(doc(db, 'campaigns', id));
    showToast('Campanha excluída.');
    fillCampaignForm();
    await loadCampaigns();
  } catch (error) {
    console.error(error);
    showToast(`Falha ao excluir: ${error?.message || error}`, false);
  }
});

document.getElementById('campaign-search')?.addEventListener('input', () => renderCampaigns());
document.getElementById('campaign-filter-status')?.addEventListener('change', () => renderCampaigns());

document.addEventListener('click', async (event) => {
  const copyButton = event.target.closest('[data-copy-campaign]');
  if (copyButton) {
    const item = campaigns.find(campaign => campaign.id === copyButton.getAttribute('data-copy-campaign'));
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.message || '');
      showToast('Mensagem copiada.');
    } catch (_) {
      showToast('Não foi possível copiar automaticamente.', false);
    }
    return;
  }

  const whatsappButton = event.target.closest('[data-whatsapp-campaign]');
  if (whatsappButton) {
    const item = campaigns.find(campaign => campaign.id === whatsappButton.getAttribute('data-whatsapp-campaign'));
    if (!item) return;
    window.open(getCampaignWhatsappUrl(item), '_blank');
    return;
  }

  const editButton = event.target.closest('[data-edit-campaign]');
  if (editButton) {
    const item = campaigns.find(campaign => campaign.id === editButton.getAttribute('data-edit-campaign'));
    if (!item) return;
    fillCampaignForm(item);
    setActiveTab('campaigns');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const toggleButton = event.target.closest('[data-toggle-campaign]');
  if (toggleButton) {
    const item = campaigns.find(campaign => campaign.id === toggleButton.getAttribute('data-toggle-campaign'));
    if (!item) return;
    const nextStatus = item.status === 'active' ? 'paused' : 'active';
    await updateDoc(doc(db, 'campaigns', item.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    showToast(nextStatus === 'active' ? 'Campanha ativada.' : 'Campanha pausada.');
    await loadCampaigns();
  }
});


document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const whatsappGroupInput = document.getElementById('setting-whatsapp-group');
  settings = {
    whatsapp: document.getElementById('setting-whatsapp').value.trim(),
    instagram: document.getElementById('setting-instagram').value.trim(),
    channel: document.getElementById('setting-channel').value.trim(),
    whatsappGroup: whatsappGroupInput ? whatsappGroupInput.value.trim() : '',
    siteUrl: document.getElementById('setting-siteurl').value.trim(),
    catalogosUrl: document.getElementById('setting-catalogos-url')?.value.trim() || 'https://cabanacriativa.com.br/catalogos',
    defaultMsg: document.getElementById('setting-defaultmsg').value.trim(),
    heroPrimaryLabel: document.getElementById('setting-hero-primary-label').value.trim(),
    heroSecondaryLabel: document.getElementById('setting-hero-secondary-label').value.trim(),
    sectionWhatsappLabel: document.getElementById('setting-section-whatsapp-label').value.trim(),
    heroSecondaryMsg: document.getElementById('setting-hero-secondary-msg').value.trim(),
    productMsgTemplate: document.getElementById('setting-product-msg-template').value.trim(),
  };
  settings.whatsapp = normalizeWhatsAppNumber(settings.whatsapp);
  settings.instagram = String(settings.instagram || '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@+/, '').replace(/\/+$/, '');
  settings.channel = String(settings.channel || '').replace(/^https?:\/\/whatsapp\.com\/channel\//i, '').replace(/^https?:\/\/chat\.whatsapp\.com\//i, '').replace(/^https?:\/\/whatsapp\.com\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  settings.whatsappGroup = String(settings.whatsappGroup || '').replace(/^https?:\/\/chat\.whatsapp\.com\//i, '').replace(/^https?:\/\/whatsapp\.com\/channel\//i, '').replace(/^https?:\/\/whatsapp\.com\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  settings.siteUrl = String(settings.siteUrl || '').replace(/^https?:\/\//i, '').replace(/^\/+/, '').replace(/\/+$/, '');
  await setDoc(doc(db, 'settings', 'site'), { ...DEFAULT_SETTINGS, ...settings, updatedAt: serverTimestamp() }, { merge: true });
  await touchSiteVersion();
  showToast('Centro de controle salvo com sucesso.');
});

document.getElementById('home-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  homeSettings = {
    heroBadge: document.getElementById('home-hero-badge').value.trim(),
    heroImage: normalizeImageUrl(document.getElementById('home-hero-image').value.trim()),
    heroTitleHtml: document.getElementById('home-hero-title').value.trim(),
    heroDescription: document.getElementById('home-hero-description').value.trim(),
    heroCardTitle: document.getElementById('home-hero-card-title').value.trim(),
    heroCardSubtitle: document.getElementById('home-hero-card-subtitle').value.trim(),
    catalogTitle: document.getElementById('home-catalog-title').value.trim(),
    catalogDescription: document.getElementById('home-catalog-description').value.trim(),
    catalogosCtaTitle: document.getElementById('home-catalogos-cta-title').value.trim(),
    catalogosCtaText: document.getElementById('home-catalogos-cta-text').value.trim(),
    catalogosCtaLabel: document.getElementById('home-catalogos-cta-label').value.trim(),
    cardNoticeTitle: document.getElementById('home-card-notice-title').value.trim(),
    cardNoticeText: document.getElementById('home-card-notice-text').value.trim(),
    cardDetailsLabel: document.getElementById('home-card-details-label').value.trim(),
    cardConsultLabel: document.getElementById('home-card-consult-label').value.trim(),
    howBadge: document.getElementById('home-how-badge').value.trim(),
    howTitle: document.getElementById('home-how-title').value.trim(),
    howDescription: document.getElementById('home-how-description').value.trim(),
    howSteps: collectRepeatableRows('home-how-steps', 'how'),
    ctaBadge: document.getElementById('home-cta-badge').value.trim(),
    ctaTitle: document.getElementById('home-cta-title').value.trim(),
    ctaDescription: document.getElementById('home-cta-description').value.trim(),
    ctaCardTitle: document.getElementById('home-cta-card-title').value.trim(),
    ctaChecklist: collectRepeatableRows('home-cta-items', 'cta'),
    faqTitle: document.getElementById('home-faq-title').value.trim(),
    faqs: collectRepeatableRows('home-faq-list', 'faq'),
    testimonialsTitle: document.getElementById('home-testimonials-title').value.trim(),
    testimonialsDescription: document.getElementById('home-testimonials-description').value.trim(),
    testimonials: collectRepeatableRows('home-testimonials-list', 'testimonial'),
  };
  await setDoc(doc(db, 'settings', 'home'), { ...structuredClone(DEFAULT_HOME), ...homeSettings, updatedAt: serverTimestamp() }, { merge: true });
  await touchSiteVersion();
  showToast('Home do site salva com sucesso.');
});

document.getElementById('preview-whatsapp-btn').addEventListener('click', () => {
  const phone = normalizeWhatsAppNumber(document.getElementById('setting-whatsapp').value.trim());
  const text = document.getElementById('setting-hero-secondary-msg').value.trim() || document.getElementById('setting-defaultmsg').value.trim();
  const url = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
});

document.getElementById('product-category-filter-admin').addEventListener('change', () => {
  renderProductsWithCurrentFilter();
});

document.getElementById('select-all-products').addEventListener('change', (e) => {
  document.querySelectorAll('.product-bulk-checkbox').forEach(cb => cb.checked = e.target.checked);
  updateBulkSelectionCount();
});

async function applyBulkCategory(mode = 'add') {
  const category = document.getElementById('bulk-category-select').value;
  const ids = Array.from(document.querySelectorAll('.product-bulk-checkbox:checked')).map(cb => cb.dataset.id);
  if (!category) return showToast('Escolha uma categoria para a ação em lote.', false);
  if (!ids.length) return showToast('Selecione pelo menos um produto.', false);
  for (const id of ids) {
    const product = products.find(p => p.id === id);
    if (!product) continue;
    let nextCategories = Array.isArray(product.categories) ? [...product.categories] : [];
    if (mode === 'add' && !nextCategories.includes(category)) nextCategories.push(category);
    if (mode === 'remove') nextCategories = nextCategories.filter(item => item !== category);
    await updateDoc(doc(db, 'produtos', id), { categories: nextCategories, updatedAt: serverTimestamp() });
  }
  await loadProducts();
  await touchSiteVersion();
  showToast(mode === 'add' ? 'Categoria aplicada em lote.' : 'Categoria removida em lote.');
}

document.getElementById('bulk-add-category-btn').addEventListener('click', () => applyBulkCategory('add'));
document.getElementById('bulk-remove-category-btn').addEventListener('click', () => applyBulkCategory('remove'));

async function applyBulkStatus(status) {
  const ids = Array.from(document.querySelectorAll('.product-bulk-checkbox:checked')).map(cb => cb.dataset.id);
  if (!ids.length) return showToast('Selecione pelo menos um produto.', false);
  for (const id of ids) {
    await updateDoc(doc(db, 'produtos', id), { status, updatedAt: serverTimestamp() });
  }
  await loadProducts();
  await touchSiteVersion();
  showToast(status === 'published' ? 'Produtos publicados com sucesso.' : 'Produtos ocultados com sucesso.');
}

document.getElementById('bulk-publish-btn')?.addEventListener('click', () => applyBulkStatus('published'));
document.getElementById('bulk-hide-btn')?.addEventListener('click', () => applyBulkStatus('hidden'));

async function applyBulkFeatured(featured) {
  const ids = Array.from(document.querySelectorAll('.product-bulk-checkbox:checked')).map(cb => cb.dataset.id);
  if (!ids.length) return showToast('Selecione pelo menos um produto.', false);
  for (const id of ids) {
    await updateDoc(doc(db, 'produtos', id), { featured: Boolean(featured), updatedAt: serverTimestamp() });
  }
  await loadProducts();
  await touchSiteVersion();
  showToast(featured ? 'Produtos adicionados aos destaques.' : 'Produtos removidos dos destaques.');
}

document.getElementById('bulk-feature-btn')?.addEventListener('click', () => applyBulkFeatured(true));
document.getElementById('bulk-unfeature-btn')?.addEventListener('click', () => applyBulkFeatured(false));

document.getElementById('sync-categories-btn').addEventListener('click', syncCategoriesFromProducts);

document.getElementById('export-backup-btn').addEventListener('click', () => {
  const snapshot = buildBackupSnapshot();
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  a.href = url;
  a.download = `cabana-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup exportado com sucesso.');
});

document.getElementById('import-backup-btn').addEventListener('click', async () => {
  const file = document.getElementById('import-backup-file').files?.[0];
  if (!file) return showToast('Selecione um arquivo JSON.', false);
  if (!confirm('Isso vai restaurar o snapshot e sobrescrever a base atual. Deseja continuar?')) return;

  try {
    const text = await file.text();
    const snapshot = JSON.parse(text);
    await importBackupSnapshot(snapshot);
    await touchSiteVersion();
    showToast('Backup importado e restaurado com sucesso.');
  } catch (error) {
    console.error(error);
    showToast('Falha ao importar o backup.', false);
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = 'admin.html';
    return;
  }
  els.adminEmail.textContent = user.email || 'Administrador';
  await refreshAll();
  fillProductForm();
  fillCategoryForm();
  fillCatalogoForm();
  setActiveTab('dashboard');
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await signOut(auth);
  window.location.href = 'admin.html';
});


document.getElementById('save-catalog-global-settings')?.addEventListener('click', saveCatalogGlobalSettings);


document.querySelectorAll('[data-close-catalogo-modal]').forEach((button) => {
  button.addEventListener('click', closeCatalogoModal);
});

document.getElementById('catalogo-form')?.addEventListener('submit', saveCatalogoFromModal);

document.getElementById('catalogo-search')?.addEventListener('input', renderCatalogos);

document.addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit-catalogo]');
  if (editButton) {
    const item = catalogos.find((catalogo) => catalogo.id === editButton.getAttribute('data-edit-catalogo'));
    if (item) openCatalogoModal(item);
    return;
  }

  const deleteButton = event.target.closest('[data-delete-catalogo]');
  if (deleteButton) {
    await deleteCatalogoById(deleteButton.getAttribute('data-delete-catalogo'));
  }
});

document.getElementById('delete-catalogo-btn')?.addEventListener('click', async () => {
  const id = document.getElementById('catalogo-id')?.value || '';
  await deleteCatalogoById(id);
});


document.getElementById('add-catalog-page-btn')?.addEventListener('click', () => addCatalogPageRow());

document.addEventListener('click', (event) => {
  const removePageButton = event.target.closest('[data-remove-catalog-page]');
  if (!removePageButton) return;
  const index = Number(removePageButton.getAttribute('data-remove-catalog-page'));
  const pages = collectCatalogPagesFromForm().filter((_, itemIndex) => itemIndex !== index);
  renderCatalogPageRows(pages);
});
