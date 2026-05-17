import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js';
import { getFirestore, collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyBtulx9OCPyabF8bIpqEAvvWw9I4Oyx9so",
  authDomain: "cabana-criativa.firebaseapp.com",
  projectId: "cabana-criativa",
  storageBucket: "cabana-criativa.firebasestorage.app",
  messagingSenderId: "532443423210",
  appId: "1:532443423210:web:6f52d60200b8f72b68ca6b"
};

const SITE_URL = 'https://cabanacriativa.com.br';
const DEFAULT_IMAGE = 'https://i.imgur.com/qa9Fr0D.jpeg';

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function normalizeImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return DEFAULT_IMAGE;
  if (raw.includes('imgur.com/') && !raw.includes('i.imgur.com/')) {
    const clean = raw.split('?')[0].split('#')[0].replace(/\/+$/, '');
    const id = clean.split('/').pop();
    if (id && !id.includes('.')) return `https://i.imgur.com/${id}.jpg`;
  }
  return raw;
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const handler = async (event) => {
  const slug = event.queryStringParameters?.p || event.queryStringParameters?.slug || '';

  try {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const db = getFirestore(app);

    const productsSnap = await getDocs(collection(db, 'produtos'));
    let product = null;

    productsSnap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const productSlug = data.slug || slugify(data.nome || data.name || docSnap.id);
      if (productSlug === slug) {
        const images = Array.isArray(data.images) ? data.images.map(normalizeImageUrl).filter(Boolean) : [];
        product = {
          slug: productSlug,
          name: data.nome || data.name || 'Produto Cabana Criativa',
          desc: data.desc || data.description || 'Consulte disponibilidade, personalização e valor no atendimento.',
          image: normalizeImageUrl(data.cover || data.imagem || data.image || images[0] || DEFAULT_IMAGE),
        };
      }
    });

    if (!product) {
      product = {
        slug: '',
        name: 'Cabana Criativa',
        desc: 'Catálogo de personalizados criativos feitos com carinho.',
        image: DEFAULT_IMAGE,
      };
    }

    const targetUrl = `${SITE_URL}/#produto-${encodeURIComponent(product.slug || '')}`;

    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(product.name)} | Cabana Criativa</title>
  <meta name="description" content="${escapeHtml(product.desc)}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="${escapeHtml(product.name)} | Cabana Criativa">
  <meta property="og:description" content="${escapeHtml(product.desc)}">
  <meta property="og:image" content="${escapeHtml(product.image)}">
  <meta property="og:image:secure_url" content="${escapeHtml(product.image)}">
  <meta property="og:url" content="${escapeHtml(targetUrl)}">
  <meta property="og:site_name" content="Cabana Criativa">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(product.name)} | Cabana Criativa">
  <meta name="twitter:description" content="${escapeHtml(product.desc)}">
  <meta name="twitter:image" content="${escapeHtml(product.image)}">
  <meta http-equiv="refresh" content="0; url=${escapeHtml(targetUrl)}">
</head>
<body>
  <p>Redirecionando para o produto...</p>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`;

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
      body: html,
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: `Erro ao gerar compartilhamento: ${error.message}`,
    };
  }
};
