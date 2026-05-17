import { collection, getDocs, getDoc, doc } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';
import { db } from '../../firebase-config.js';
import { DEFAULT_CONFIG, DEFAULT_HOME } from '../shared/schema-defaults.js';
import { slugify, normalizeImageUrl } from '../shared/utils.js';
import { loadSiteCache, saveSiteCache, isCacheUsable } from './site-cache.js';

let Config = { ...DEFAULT_CONFIG };
let HomeConfig = structuredClone(DEFAULT_HOME);
let Categories = [{ id: 'todos', label: 'Todos' }];
let Products = [];

function applySnapshot(snapshot) {
  Config = { ...DEFAULT_CONFIG, ...(snapshot?.Config || {}) };
  HomeConfig = { ...structuredClone(DEFAULT_HOME), ...(snapshot?.HomeConfig || {}) };
  Categories = Array.isArray(snapshot?.Categories) && snapshot.Categories.length ? snapshot.Categories : [{ id: 'todos', label: 'Todos' }];
  Products = Array.isArray(snapshot?.Products) ? snapshot.Products : [];
}

async function getRemoteContentVersion() {
  const settingsSnap = await getDoc(doc(db, 'settings', 'site'));
  return settingsSnap.exists() ? Number(settingsSnap.data()?.contentVersion || 1) : 1;
}

function rerenderIfReady() {
  try {
    renderHomeSections();
    if (window.App) {
      window.App.renderCategories();
      window.App.renderProducts();
      window.App.handleHash();
    }
  } catch (error) {
    console.warn('Re-render após atualização em background falhou:', error);
  }
}

async function loadFullSiteDataAndCache(versionOverride = null) {
  const [productsSnap, categoriesSnap, settingsSnap, homeSnap] = await Promise.all([
    getDocs(collection(db, 'produtos')),
    getDocs(collection(db, 'categorias')),
    getDoc(doc(db, 'settings', 'site')),
    getDoc(doc(db, 'settings', 'home')),
  ]);

  Config = settingsSnap.exists() ? { ...DEFAULT_CONFIG, ...settingsSnap.data() } : { ...DEFAULT_CONFIG };
  HomeConfig = homeSnap.exists() ? { ...structuredClone(DEFAULT_HOME), ...homeSnap.data() } : structuredClone(DEFAULT_HOME);

  const loadedProducts = [];
  productsSnap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const nome = data.nome || data.name || 'Produto sem nome';
    const descricao = data.desc || data.description || 'Consulte disponibilidade, personalização e valor final no WhatsApp.';
    let images = [];
    if (Array.isArray(data.images) && data.images.length) images = data.images.map(normalizeImageUrl);
    else if (data.imagem || data.image) images = [normalizeImageUrl(data.imagem || data.image)];
    else images = ['https://i.imgur.com/qa9Fr0D.jpeg'];

    loadedProducts.push({
      id: docSnap.id,
      slug: data.slug || slugify(nome || docSnap.id),
      categories: Array.isArray(data.categories) && data.categories.length ? data.categories : ['todos'],
      name: nome,
      desc: descricao,
      images,
      status: data.status || 'published',
      featured: Boolean(data.featured),
      order: Number(data.order || 0),
      cover: normalizeImageUrl(data.cover || images[0] || 'https://i.imgur.com/qa9Fr0D.jpeg'),
    });
  });
  Products = loadedProducts;

  const loadedCategories = [];
  categoriesSnap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const slug = data.slug || slugify(data.nome || data.label || data.name || docSnap.id);
    loadedCategories.push({
      id: slug,
      label: data.nome || data.label || data.name || slug,
      order: Number(data.order || 0),
    });
  });

  if (loadedCategories.length) {
    Categories = [{ id: 'todos', label: 'Todos' }, ...loadedCategories.sort((a,b) => a.order - b.order || a.label.localeCompare(b.label, 'pt-BR'))];
  } else {
    const categoryIds = new Set();
    loadedProducts.forEach((product) => (product.categories || []).forEach((cat) => { if (cat && cat !== 'todos') categoryIds.add(cat); }));
    Categories = [{ id: 'todos', label: 'Todos' }, ...Array.from(categoryIds).map((id) => ({ id, label: String(id).replace(/-/g, ' ').replace(/\w/g, (m) => m.toUpperCase()) }))];
  }

  saveSiteCache({
    version: Number(versionOverride ?? Config.contentVersion ?? 1),
    Config,
    HomeConfig,
    Categories,
    Products,
  });
}

async function refreshSiteDataInBackground(cache) {
  try {
    const remoteVersion = await getRemoteContentVersion();
    const cachedVersion = Number(cache?.version || 0);
    if (remoteVersion > cachedVersion) {
      await loadFullSiteDataAndCache(remoteVersion);
      rerenderIfReady();
    }
  } catch (error) {
    console.warn('Falha na validação de versão do cache:', error);
  }
}

async function loadSiteDataFromFirestore() {
  const cached = loadSiteCache();
  if (cached && isCacheUsable(cached)) {
    applySnapshot(cached);
    refreshSiteDataInBackground(cached);
    return;
  }

  try {
    await loadFullSiteDataAndCache();
  } catch (error) {
    console.error('Erro ao carregar dados do Firestore:', error);
    if (cached) {
      applySnapshot(cached);
      return;
    }
    Products = [];
    Categories = [{ id: 'todos', label: 'Todos' }];
    Config = { ...DEFAULT_CONFIG };
    HomeConfig = structuredClone(DEFAULT_HOME);
  }
}

function getDefaultWhatsAppLink() {
  const text = Config.heroSecondaryMsg || Config.defaultMsg;
  return `https://api.whatsapp.com/send?phone=${Config.whatsapp}&text=${encodeURIComponent(text)}`;
}

  function getDefaultWhatsAppLink() {
    const text = Config.heroSecondaryMsg || Config.defaultMsg;
    return `https://api.whatsapp.com/send?phone=${Config.whatsapp}&text=${encodeURIComponent(text)}`;
  }


  function renderHomeSections() {
    document.getElementById('hero-badge').innerHTML = `<i class="fas fa-star"></i> ${HomeConfig.heroBadge || ''}`;
    document.getElementById('hero-title').innerHTML = HomeConfig.heroTitleHtml || '';
    document.getElementById('hero-description').innerHTML = HomeConfig.heroDescription || '';
    document.getElementById('hero-image').src = HomeConfig.heroImage || DEFAULT_HOME.heroImage;
    document.getElementById('hero-card-title').textContent = HomeConfig.heroCardTitle || '';
    document.getElementById('hero-card-subtitle').textContent = HomeConfig.heroCardSubtitle || '';
    document.getElementById('catalog-title').textContent = HomeConfig.catalogTitle || '';
    document.getElementById('catalog-description').textContent = HomeConfig.catalogDescription || '';
    document.getElementById('how-badge').innerHTML = `<i class="fas fa-sparkles"></i> ${HomeConfig.howBadge || ''}`;
    document.getElementById('how-title').textContent = HomeConfig.howTitle || '';
    document.getElementById('how-description').textContent = HomeConfig.howDescription || '';
    document.getElementById('cta-badge').innerHTML = `<i class="fas fa-message"></i> ${HomeConfig.ctaBadge || ''}`;
    document.getElementById('cta-title').textContent = HomeConfig.ctaTitle || '';
    document.getElementById('cta-description').textContent = HomeConfig.ctaDescription || '';
    document.getElementById('cta-card-title').textContent = HomeConfig.ctaCardTitle || '';
    document.getElementById('faq-title').textContent = HomeConfig.faqTitle || '';
    document.getElementById('testimonials-title').textContent = HomeConfig.testimonialsTitle || '';
    document.getElementById('testimonials-description').textContent = HomeConfig.testimonialsDescription || '';

    document.getElementById('hero-primary-label').textContent = Config.heroPrimaryLabel || 'Ver catálogo';
    document.getElementById('hero-secondary-label').textContent = Config.heroSecondaryLabel || 'Pedir orçamento';
    document.getElementById('section-whatsapp-label').textContent = Config.sectionWhatsappLabel || 'Chamar no WhatsApp';

    const howGrid = document.getElementById('how-steps-grid');
    howGrid.innerHTML = (HomeConfig.howSteps || []).map(step => `<div class="rounded-3xl bg-brand-bg p-6"><div class="w-12 h-12 rounded-2xl bg-white text-brand-primary flex items-center justify-center shadow-soft mb-5"><i class="${step.icon || 'fas fa-star'}"></i></div><h3 class="text-xl font-bold text-brand-dark mb-2">${step.title || ''}</h3><p class="text-sm text-gray-600">${step.text || ''}</p></div>`).join('');

    document.getElementById('cta-checklist').innerHTML = (HomeConfig.ctaChecklist || []).map(item => `<li class="flex gap-3"><i class="fas fa-check text-brand-primary mt-1"></i><span>${item}</span></li>`).join('');
    document.getElementById('faq-list').innerHTML = (HomeConfig.faqs || []).map(item => `<details class="group bg-brand-bg rounded-2xl p-5"><summary class="flex items-center justify-between cursor-pointer list-none font-bold text-brand-dark">${item.question}<i class="fas fa-plus text-brand-primary group-open:rotate-45 transition"></i></summary><p class="text-sm text-gray-600 mt-3 leading-relaxed">${item.answer}</p></details>`).join('');
    document.getElementById('testimonials-grid').innerHTML = (HomeConfig.testimonials || []).map(item => `<div class="bg-white rounded-[1.8rem] p-4 shadow-soft border border-gray-100"><div class="rounded-[1.4rem] overflow-hidden bg-brand-bg mb-3 aspect-[4/5]"><img src="${item.image}" alt="Depoimento" class="w-full h-full object-cover"></div><div class="flex text-yellow-400 gap-1 mb-2 text-sm"><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i></div><p class="text-sm text-gray-600">${item.text}</p></div>`).join('');
  }

  function applyGlobalLinks() {
    const map = {
      'instagram-header-link': Config.instagram,
      'instagram-footer-link': Config.instagram,
      'catalog-channel-link': Config.channel,
      'nav-whatsapp-link': getDefaultWhatsAppLink(),
      'hero-whatsapp-link': getDefaultWhatsAppLink(),
      'footer-whatsapp-link': getDefaultWhatsAppLink(),
      'section-whatsapp-link': getDefaultWhatsAppLink(),
    };
    Object.entries(map).forEach(([id, href]) => { const el = document.getElementById(id); if (el) el.href = href; });
  }

  function getShareableProductLink(product) {
    const fallbackBase = Config.siteUrl || 'https://cabanacriativa.netlify.app';
    const current = (window.location && window.location.origin && window.location.origin !== 'null')
      ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`
      : fallbackBase;
    return `${current}#produto-${product.slug}`;
  }

  function openWhatsAppProduct(product) {
    const productLink = getShareableProductLink(product);
    const text = `Olá! Gostei do modelo ${product.name} e quero consultar disponibilidade, personalização e valor.\n\nLink direto do item: ${productLink}`;
    window.open(`https://api.whatsapp.com/send?phone=${Config.whatsapp}&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  const App = {
    state: { selectedCategory: 'todos', search: '', currentProduct: null, currentImageIndex: 0 },

    init() {
      renderHomeSections();
      applyGlobalLinks();
      this.renderCategoryFilter();
      this.renderCategoryPills();
      this.bindEvents();
      this.renderProducts();
      this.handleHash();
      window.addEventListener('popstate', () => this.handleHash());
    },

    bindEvents() {
      document.getElementById('search-input').addEventListener('input', (e) => {
        this.state.search = e.target.value.toLowerCase().trim();
        this.renderProducts();
      });
      document.getElementById('category-filter').addEventListener('change', (e) => {
        this.state.selectedCategory = e.target.value;
        this.syncActiveCategoryUI();
        this.renderProducts();
      });
    },

    renderCategoryFilter() {
      document.getElementById('category-filter').innerHTML = Categories.map(cat => `<option value="${cat.id}">${cat.label}</option>`).join('');
    },

    renderCategoryPills() {
      const container = document.getElementById('category-pills');
      container.innerHTML = Categories.map(cat => `<button class="category-pill whitespace-nowrap rounded-full px-5 py-3 text-sm font-bold transition border" data-id="${cat.id}" onclick="App.setCategory('${cat.id}')">${cat.label}</button>`).join('');
      this.syncActiveCategoryUI();
    },

    setCategory(categoryId) {
      this.state.selectedCategory = categoryId;
      document.getElementById('category-filter').value = categoryId;
      this.syncActiveCategoryUI();
      this.renderProducts();
    },

    syncActiveCategoryUI() {
      document.querySelectorAll('.category-pill').forEach(btn => {
        const active = btn.dataset.id === this.state.selectedCategory;
        btn.className = active
          ? 'category-pill whitespace-nowrap rounded-full px-5 py-3 text-sm font-bold transition border bg-brand-primary text-white border-brand-primary shadow-lg'
          : 'category-pill whitespace-nowrap rounded-full px-5 py-3 text-sm font-bold transition border bg-white text-gray-600 border-gray-200 hover:border-brand-primary hover:text-brand-primary';
      });
    },

    filteredProducts() {
      return Products.filter(product => {
        const matchesCategory = this.state.selectedCategory === 'todos' || (product.categories || []).includes(this.state.selectedCategory);
        const haystack = `${product.name} ${product.desc} ${(product.categories || []).join(' ')}`.toLowerCase();
        const matchesSearch = !this.state.search || haystack.includes(this.state.search);
        return matchesCategory && matchesSearch;
      });
    },

    renderProducts() {
      let list = this.filteredProducts();
      list = list.filter(product => (product.status || 'published') === 'published');
      list = [...list].sort((a, b) => {
        const fa = a.featured ? 1 : 0;
        const fb = b.featured ? 1 : 0;
        if (fa !== fb) return fb - fa;
        const oa = Number(a.order || 0);
        const ob = Number(b.order || 0);
        if (oa !== ob) return oa - ob;
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
      });
      const grid = document.getElementById('products-grid');
      const empty = document.getElementById('empty-state');
      if (!list.length) {
        grid.innerHTML = '';
        empty.classList.remove('hidden');
        return;
      }
      empty.classList.add('hidden');
      grid.innerHTML = list.map(product => {
        const firstCategory = (product.categories || []).find(c => c !== 'todos') || 'todos';
        const categoryLabel = Categories.find(cat => cat.id === firstCategory)?.label || 'Catálogo';
        const firstImage = product.cover || ((product.images && product.images[0]) ? product.images[0] : 'https://i.imgur.com/qa9Fr0D.jpeg');
        const imageCount = Array.isArray(product.images) ? product.images.length : 0;
        return `
          <article id="produto-${product.slug}" data-product-slug="${product.slug}" class="product-card group bg-white rounded-[1.8rem] overflow-hidden border border-gray-100 shadow-soft hover:-translate-y-1 transition duration-300 flex flex-col scroll-mt-32">
            <button onclick="App.openModal('${product.id}')" class="relative h-72 bg-gray-100 overflow-hidden text-left">
              <img src="${firstImage}" alt="${product.name}" class="product-image w-full h-full object-cover">
              ${imageCount > 1 ? `<div class="absolute top-4 right-4 bg-black/70 text-white text-[10px] px-2.5 py-1 rounded-full uppercase tracking-[0.18em] font-bold"><i class='fas fa-images mr-1'></i>${imageCount} fotos</div>` : ''}
              <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5"><span class="inline-flex bg-white/15 backdrop-blur text-white rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em]">${categoryLabel}</span></div>
            </button>
            <div class="p-5 flex flex-col flex-1">
              <h3 class="text-xl font-bold text-brand-dark mb-2 leading-tight">${product.name}</h3>
              <p class="text-sm text-gray-600 leading-relaxed flex-1 mb-5">${product.desc}</p>
              <div class="rounded-2xl bg-brand-bg border border-[#efe1d7] p-4 mb-4"><p class="text-[11px] uppercase tracking-[0.18em] text-gray-500 font-bold mb-1">Atendimento consultivo</p><p class="text-sm text-brand-dark font-semibold">Disponibilidade, personalização e valor sob consulta</p></div>
              <div class="grid grid-cols-2 gap-3">
                <button onclick="App.openModal('${product.id}')" class="inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-brand-bg text-brand-dark border border-gray-200 px-4 py-3 text-xs font-bold uppercase tracking-wide transition"><i class="fas fa-eye"></i> Ver detalhes</button>
                <button onclick="App.askProduct('${product.id}')" class="inline-flex items-center justify-center gap-2 rounded-full bg-brand-primary hover:bg-brand-dark text-white px-4 py-3 text-xs font-bold uppercase tracking-wide transition"><i class="fab fa-whatsapp"></i> Consultar</button>
              </div>
            </div>
          </article>
        `;
      }).join('');
    },

    findProduct(id) { return Products.find(item => String(item.id) === String(id)); },
    askProduct(id) { const product = this.findProduct(id); if (product) openWhatsAppProduct(product); },

    openModal(id) {
      const product = this.findProduct(id);
      if (!product) return;
      this.state.currentProduct = product;
      this.state.currentImageIndex = 0;
      document.getElementById('modal-title').innerText = product.name;
      document.getElementById('modal-description').innerText = product.desc;
      const firstCategory = (product.categories || []).find(c => c !== 'todos') || 'todos';
      document.getElementById('modal-category').innerText = Categories.find(cat => cat.id === firstCategory)?.label || 'Catálogo';
      document.getElementById('modal-main-image').src = product.cover || product.images[0];
      document.getElementById('modal-main-image').alt = product.name;
      document.getElementById('modal-whatsapp').onclick = () => { openWhatsAppProduct(product); return false; };
      document.getElementById('modal-thumbs').innerHTML = product.images.map((image, index) => `<button onclick="App.setModalImage(${index})" class="shrink-0 rounded-2xl overflow-hidden border-2 ${index === 0 ? 'border-brand-primary' : 'border-transparent'}"><img src="${image}" alt="${product.name}" class="w-20 h-20 object-cover"></button>`).join('');
      document.getElementById('product-modal').classList.add('active');
      history.pushState(null, '', `#produto-${product.slug}`);
    },

    setModalImage(index) {
      const product = this.state.currentProduct;
      if (!product) return;
      this.state.currentImageIndex = index;
      document.getElementById('modal-main-image').src = product.images[index];
      document.getElementById('modal-thumbs').innerHTML = product.images.map((image, i) => `<button onclick="App.setModalImage(${i})" class="shrink-0 rounded-2xl overflow-hidden border-2 ${i === index ? 'border-brand-primary' : 'border-transparent'}"><img src="${image}" alt="${product.name}" class="w-20 h-20 object-cover"></button>`).join('');
    },

    closeModal() {
      document.getElementById('product-modal').classList.remove('active');
      if (window.location.hash.startsWith('#produto-')) history.pushState(null, '', window.location.pathname + window.location.search);
    },

    getProductLink(product) { return `${(window.location.protocol === 'file:') ? 'https://cabanacriativa.netlify.app/' : `${window.location.origin}${window.location.pathname}`}#produto-${product.slug}`; },

    highlightProductCard(slug) {
      const card = document.getElementById(`produto-${slug}`);
      if (!card) return;
      card.classList.remove('product-card-highlight', 'product-highlight-ring');
      void card.offsetWidth;
      card.classList.add('product-card-highlight', 'product-highlight-ring');
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => card.classList.remove('product-card-highlight', 'product-highlight-ring'), 3200);
    },

    copyProductLink() {
      const product = this.state.currentProduct;
      if (!product) return;
      const link = this.getProductLink(product);
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(() => alert('Link copiado com sucesso!')); else alert(link);
    },

    handleHash() {
      const hash = window.location.hash;
      if (!hash.startsWith('#produto-')) return;
      const slug = hash.replace('#produto-', '');
      const product = Products.find(item => item.slug === slug);
      if (!product) return;
      this.state.selectedCategory = 'todos';
      document.getElementById('category-filter').value = 'todos';
      this.syncActiveCategoryUI();
      this.renderProducts();
      setTimeout(() => { this.highlightProductCard(slug); this.openModal(product.id); }, 180);
    },

    resetFilters() {
      this.state.search = '';
      this.state.selectedCategory = 'todos';
      document.getElementById('search-input').value = '';
      document.getElementById('category-filter').value = 'todos';
      this.syncActiveCategoryUI();
      this.renderProducts();
    }
  };

  window.App = App;

  async function main() {
    await loadSiteDataFromFirestore();
    App.init();
  }

  main();