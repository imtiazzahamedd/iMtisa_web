// ============ FIREBASE CONFIGURATION ============
const firebaseConfig = {
    apiKey: "AIzaSyCnv0Xh6gla6Vahyq5RUoxzRYRXgYRm3AI",
    authDomain: "imtisa-inventory.firebaseapp.com",
    databaseURL: "https://imtisa-inventory-default-rtdb.firebaseio.com",
    projectId: "imtisa-inventory",
    storageBucket: "imtisa-inventory.firebasestorage.app",
    messagingSenderId: "744572780865",
    appId: "1:744572780865:web:8d8fc15cb176d7d735e1c0",
    measurementId: "G-RELVLE0F27"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const syncKey = 'imtisa_main_sync';

// ============ STATE MANAGEMENT ============
let allProducts = [];
let allSales = [];
let cart = [];
let wishlist = JSON.parse(localStorage.getItem('imtisa_wishlist')) || [];
let currentCategory = 'All';
let theme = localStorage.getItem('imtisa_theme') || 'dark';
let currentGalleryImages = [];
let activePromo = null;


// ============ INITIALIZATION ============
document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    fetchData();
    setupEventListeners();
    updateCartUI();
    updateWishlistUI();
});

function fetchData() {
    // 1. Fetch Categories (Always extract from active products to fulfill user request)
    db.ref(syncKey + '/categories').on('value', (snapshot) => {
        // Even if we have a categories list, we'll verify they have products
        extractCategoriesFromProducts();
    });

    // 2. Fetch Products
    db.ref(syncKey + '/products').on('value', (snapshot) => {
        const val = snapshot.val();
        console.log("Products received from Firebase:", val ? (Array.isArray(val) ? val.length : Object.keys(val).length) : 0);
        if (Array.isArray(val)) {
            allProducts = val.filter(p => p); // Remove nulls
        } else if (val && typeof val === 'object') {
            allProducts = Object.values(val);
        } else {
            allProducts = [];
        }

        // Also update categories if they are missing
        extractCategoriesFromProducts();
        updateHeroStats();
        renderProducts();
    });

    // 3. Fetch Sales
    db.ref(syncKey + '/sales').on('value', (snapshot) => {
        const val = snapshot.val();
        console.log("Sales received from Firebase:", val ? (Array.isArray(val) ? val.length : Object.keys(val).length) : 0);
        if (Array.isArray(val)) {
            allSales = val.filter(s => s);
        } else if (val && typeof val === 'object') {
            allSales = Object.values(val);
        } else {
            allSales = [];
        }
        updateHeroStats();
        renderProducts();
    });
}

function updateHeroStats() {
    const statProducts = document.getElementById('statProducts');
    const statCustomers = document.getElementById('statCustomers');

    if (statProducts) statProducts.textContent = allProducts.length + '+';

    if (statCustomers) {
        // Count unique customers by phone or name
        const uniqueCustomers = new Set();
        allSales.forEach(s => {
            if (s.customerPhone) uniqueCustomers.add(s.customerPhone);
            else if (s.customerName) uniqueCustomers.add(s.customerName);
        });

        // Show real unique customer count (plus a small base of 150 for pre-digital sales)
        const totalCustomers = 150 + uniqueCustomers.size;
        statCustomers.textContent = totalCustomers > 1000 ? (totalCustomers / 1000).toFixed(1) + 'k+' : totalCustomers + '+';
    }
}

function extractCategoriesFromProducts() {
    if (allProducts.length > 0) {
        const categories = [...new Set(allProducts.map(p => p.category).filter(c => c))];
        if (categories.length > 0) {
            renderCategoryButtons(categories);
        }
    }
}

function renderCategoryButtons(categories) {
    const categoriesList = document.getElementById('categoriesList');
    if (!categoriesList) return;

    // Filter out unique categories to avoid duplicates
    const uniqueCats = [...new Set(categories)];

    let html = `<button class="px-5 py-2.5 text-sm font-semibold category-btn ${currentCategory === 'All' ? 'category-active' : ''}" 
                onclick="filterByCategory('All')">All Collection</button>`;

    uniqueCats.forEach(cat => {
        html += `<button class="px-5 py-2.5 text-sm font-semibold category-btn ${currentCategory === cat ? 'category-active' : ''}" 
                onclick="filterByCategory('${cat}')">${cat}</button>`;
    });

    categoriesList.innerHTML = html;
}

function filterByCategory(cat) {
    currentCategory = cat;

    // Update active class on buttons
    document.querySelectorAll('.category-btn').forEach(btn => {
        if (btn.textContent.trim() === cat || (cat === 'All' && btn.textContent.trim() === 'All Collection')) {
            btn.classList.add('category-active');
        } else {
            btn.classList.remove('category-active');
        }
    });

    renderProducts();
}

function setupEventListeners() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            renderProducts(e.target.value);
        });
    }

    const checkoutForm = document.getElementById('checkoutForm');
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitOrder();
        });
    }

    const cartBtn = document.getElementById('cartBtn');
    if (cartBtn) cartBtn.addEventListener('click', toggleCart);

    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) themeToggle.addEventListener('click', toggleTheme);
}

// ============ RENDER FUNCTIONS ============
function renderCategoryButtons(categories) {
    const container = document.getElementById('categoriesList');
    let html = `<button class="category-btn px-6 py-3 rounded-2xl border font-bold hover:bg-cyan-500 hover:text-slate-900 transition-all duration-300 ${currentCategory === 'All' ? 'category-active' : ''}" onclick="filterByCategory('All')">All Collection</button>`;

    categories.forEach(cat => {
        html += `<button class="category-btn px-6 py-3 rounded-2xl border font-bold hover:bg-cyan-500 hover:text-slate-900 transition-all duration-300 ${currentCategory === cat ? 'category-active' : ''}" onclick="filterByCategory('${cat}')">${cat}</button>`;
    });

    container.innerHTML = html;
}

function filterByCategory(category) {
    currentCategory = category;
    renderProducts();
    document.querySelectorAll('.category-btn').forEach(btn => {
        if (btn.textContent === (category === 'All' ? 'All Collection' : category)) {
            btn.classList.add('category-active');
        } else {
            btn.classList.remove('category-active');
        }
    });
}


function renderProducts(searchTerm = '') {
    const container = document.getElementById('productsGrid');

    // Skeleton Loading State
    if (allProducts.length === 0) {
        container.innerHTML = Array(6).fill(0).map(() => `
            <div class="product-card p-3 animate-pulse" style="border-radius:var(--radius-lg);overflow:hidden;">
                <div style="aspect-ratio:1/1;border-radius:var(--radius-md);background:var(--bg-tertiary);margin-bottom:0.75rem;"></div>
                <div style="padding:0.5rem 0.75rem 0.75rem;">
                    <div style="height:12px;background:var(--bg-tertiary);border-radius:6px;width:75%;margin-bottom:10px;"></div>
                    <div style="height:16px;background:var(--bg-tertiary);border-radius:6px;width:45%;"></div>
                </div>
            </div>
        `).join('');
        return;
    }

    const getProductStock = (product) => {
        if (!product) return 0;
        // If variants is missing or not an array, check if product has a direct quantity
        if (!product.variants || !Array.isArray(product.variants)) {
            const qty = parseInt(product.quantity) || 0;
            const soldCount = allSales
                .filter(s => s && s.productId === product.id)
                .reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);
            return qty - soldCount;
        }

        // Calculate from variants
        return product.variants.reduce((total, v) => {
            if (!v) return total;
            const soldCount = allSales
                .filter(s => s && s.productId === product.id && s.variantId === v.id)
                .reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);
            return total + ((parseInt(v.quantity) || 0) - soldCount);
        }, 0);
    };

    // Filter and Sort: Sort by newest first (descending ID)
    let filtered = allProducts.filter(p => p && p.name);

    // Sort by newest first
    filtered.sort((a, b) => b.id - a.id);

    if (currentCategory !== 'All') {
        filtered = filtered.filter(p => p.category === currentCategory);
    }
    if (searchTerm) filtered = filtered.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center" style="padding:4rem 1rem;">
                <div style="width:64px;height:64px;background:var(--bg-tertiary);border-radius:var(--radius-xl);display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;">
                    <i class="fa-solid fa-face-frown" style="font-size:1.5rem;color:var(--text-label);"></i>
                </div>
                <p style="color:var(--text-secondary);font-size:0.9rem;font-weight:500;">No products found matching your criteria.</p>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map((product, index) => {
        const images = product.images && Array.isArray(product.images) ? product.images : (product.image ? [product.image] : []);
        const isInWishlist = wishlist.includes(product.id);
        const price = parseFloat(product.sellingPrice) || 0;
        const variants = Array.isArray(product.variants) ? product.variants : [];
        const stock = getProductStock(product);

        // Check if new (last 15 days)
        const isNew = (Date.now() - product.id) < (15 * 24 * 60 * 60 * 1000);

        return `
            <div class="product-card group relative" data-aos="fade-up" data-aos-delay="${(index % 4) * 100}" style="overflow:hidden;cursor:pointer;">
                <!-- Badges -->
                <div style="position:absolute;top:10px;left:10px;z-index:30;display:flex;flex-direction:column;gap:5px;">
                    ${isNew ? `<span style="background:var(--color-primary);color:#000;font-size:9px;font-weight:900;padding:4px 10px;border-radius:100px;text-transform:uppercase;box-shadow:0 4px 10px rgba(207,154,154,0.4);border:1px solid rgba(255,255,255,0.2);">New</span>` : ''}
                    ${stock <= 0 ? `<span style="background:#ff3b30;color:#fff;font-size:9px;font-weight:900;padding:4px 10px;border-radius:100px;text-transform:uppercase;box-shadow:0 4px 10px rgba(255,59,48,0.3);">Sold Out</span>` : ''}
                </div>

                <div class="product-image-container relative" style="aspect-ratio:1/1;overflow:hidden;cursor:pointer;" onclick="openProductModal(${product.id})">
                    ${images.length > 0
                ? `<img src="${images[0]}" class="w-full h-full object-cover main-product-img" style="display:block;${stock <= 0 ? 'filter:grayscale(0.5) opacity(0.8);' : ''}" loading="lazy">`
                : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--text-label);"><i class="fa-solid fa-image" style="font-size:2rem;"></i></div>`}
                    
                    <button onclick="event.stopPropagation(); toggleWishlist(${product.id})"
                        style="position:absolute;top:8px;right:8px;z-index:20;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:all 0.2s;cursor:pointer;${isInWishlist ? 'background:var(--color-primary);color:#000;' : 'background:rgba(0,0,0,0.35);color:rgba(255,255,255,0.8);'}">
                        <i class="fa-${isInWishlist ? 'solid' : 'regular'} fa-heart" style="font-size:11px;"></i>
                    </button>
                    
                    ${product.fbLink
                ? `<a href="${product.fbLink}" target="_blank" onclick="event.stopPropagation();"
                            style="position:absolute;bottom:8px;left:8px;z-index:20;width:32px;height:32px;background:rgba(24,119,242,0.9);color:white;border-radius:50%;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.2);transition:all 0.2s;" title="View on Facebook">
                            <i class="fa-brands fa-facebook-f" style="font-size:11px;"></i>
                          </a>`
                : ''}
                    <div class="add-to-cart-overlay" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;">
                        <span style="padding:0.5rem 1.2rem;background:white;color:#000;font-weight:700;border-radius:var(--radius-lg);font-size:0.78rem;">Details</span>
                    </div>
                </div>
                <div class="product-card-info" style="padding:0.6rem 0.75rem 0.85rem;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px;gap:4px;">
                        <h3 class="product-name" style="font-weight:700;font-size:0.82rem;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;color:var(--text-primary);flex:1;">${product.name}</h3>
                        <span style="font-size:9px;padding:2px 6px;border-radius:100px;border:1px solid var(--border-color);color:var(--text-label);white-space:nowrap;flex-shrink:0;margin-top:1px;">${product.category}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <div style="display:flex;flex-direction:column;">
                            <span class="product-price" style="font-size:0.95rem;font-weight:900;color:var(--text-primary);letter-spacing:-0.02em;">৳${price.toFixed(0)}</span>
                            <span style="font-size:9px;color:var(--text-label);font-weight:600;text-decoration:line-through;">৳${(price * 1.2).toFixed(0)}</span>
                        </div>
                        <div style="display:flex;gap:4px;">
                            ${variants.slice(0, 1).map(v => `<span style="padding:1px 6px;border:1px solid var(--border-color);border-radius:4px;color:var(--text-label);font-size:9px;font-weight:700;">${v.size || 'N/A'}</span>`).join('')}
                        </div>
                    </div>
                </div>
            </div>`;
    }).join('');
    refreshAOS();
}

// ============ PRODUCT MODAL ============
let selectedVariantId = null;

function openProductModal(productId) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    const modal = document.getElementById('productModal');
    const content = document.getElementById('modalContent');
    modal.dataset.productId = productId;
    selectedVariantId = null;

    const images = product.images && Array.isArray(product.images) ? product.images : (product.image ? [product.image] : []);
    currentGalleryImages = images;

    const price = parseFloat(product.sellingPrice) || 0;
    const variants = Array.isArray(product.variants) ? product.variants : [];

    content.innerHTML = `
        <div class="p-4 relative group/modal-img" id="modalGalleryContainer">
            ${renderModalGallery(images)}
        </div>
        <div class="p-8 flex flex-col justify-center">
            <div class="flex items-center mb-1 pr-10">
                <span class="text-pink-500 text-sm font-bold uppercase tracking-widest">${product.category}</span>
            </div>
            
            <h2 class="text-3xl font-black mb-1">${product.name}</h2>
            <p class="text-secondary text-xs mb-6 font-medium">SKU: IMT-${product.id}</p>
            <div class="text-4xl font-black text-pink-500 mb-8 flex items-baseline gap-2">
                <span class="text-lg font-bold text-secondary line-through">৳${(price * 1.2).toFixed(0)}</span>৳${price.toFixed(0)}
            </div>
            
            <div class="mb-8">
                <div class="flex justify-between items-center mb-4">
                    <label class="block text-sm font-bold text-secondary">Select Variant (Size / Color)</label>
                    <button id="clearVariantBtn" onclick="clearVariantSelection()" class="text-[10px] font-bold text-pink-500 hover:text-pink-400 transition-colors hidden">
                        Clear Selection <i class="fa-solid fa-rotate-left ml-1"></i>
                    </button>
                </div>
                <div class="flex flex-wrap gap-2">
                    ${variants.map(v => {
        if (!v) return '';
        const soldCount = allSales.filter(s => s && s.productId === product.id && s.variantId === v.id).reduce((sum, s) => sum + (parseInt(s.quantity) || 0), 0);
        const remaining = (parseInt(v.quantity) || 0) - soldCount;
        const isOutOfStock = remaining <= 0;
        return `<button onclick="${isOutOfStock ? '' : `selectVariant(this, ${v.id})`}" class="variant-pill px-4 py-2.5 rounded-xl text-sm font-bold border ${isOutOfStock ? 'opacity-30 cursor-not-allowed grayscale' : ''}">${v.size || 'N/A'} - ${v.color || 'N/A'} ${isOutOfStock ? '(Out of Stock)' : `(${remaining} left)`}</button>`;
    }).join('')}
                </div>
            </div>

            <div class="flex flex-col gap-3">
                <button onclick="addToCart(${product.id})" class="w-full py-4 bg-[#cf9a9a] text-slate-900 font-black rounded-2xl hover:bg-[#b47b7b] shadow-xl shadow-rose-900/10 transition-all flex items-center justify-center gap-3">
                    <i class="fa-solid fa-plus"></i> Add to Bag
                </button>
                <div class="flex gap-2">
                    <button onclick="toggleWishlist(${product.id})" id="modalWishBtn" class="flex-1 py-3 modal-btn rounded-xl text-xs font-bold flex items-center justify-center gap-2 ${wishlist.includes(product.id) ? 'bg-pink-500/10 text-pink-500 border-pink-500/30' : ''}">
                        <i class="fa-${wishlist.includes(product.id) ? 'solid' : 'regular'} fa-heart"></i> ${wishlist.includes(product.id) ? 'Wishlisted' : 'Wishlist'}
                    </button>
                    ${product.fbLink ?
            `<a href="${product.fbLink}" target="_blank" class="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-lg"><i class="fa-brands fa-facebook"></i> FB Post</a>` :
            `<button onclick="shareProduct(${product.id})" class="flex-1 py-3 modal-btn rounded-xl text-xs font-bold flex items-center justify-center gap-2"><i class="fa-solid fa-share-nodes"></i> Share</button>`
        }
                </div>
            </div>
            
            <div class="mt-8 pt-6 border-t border-slate-800/50">
                <div class="flex items-center gap-4 text-xs font-bold text-secondary">
                    <div class="flex items-center gap-1.5"><i class="fa-solid fa-shield-check text-cyan-400"></i> Original Product</div>
                    <div class="flex items-center gap-1.5"><i class="fa-solid fa-rotate text-cyan-400"></i> 7 Days Return</div>
                </div>
            </div>
        </div>`;

    modal.classList.remove('hidden');
    modal.querySelector('.scrollbar-hide').scrollTop = 0;
    document.body.style.overflow = 'hidden';
    initZoom();
    renderRelatedProducts(product.category, product.id);
}

function renderRelatedProducts(category, excludeId) {
    const container = document.getElementById('relatedProducts');
    const related = allProducts.filter(p => p.category === category && p.id !== excludeId).slice(0, 4);

    if (related.length === 0) {
        container.closest('div').classList.add('hidden');
        return;
    }

    container.closest('div').classList.remove('hidden');
    container.innerHTML = related.map(p => `
        <div style="cursor:pointer;" onclick="openProductModal(${p.id})">
            <div style="aspect-ratio:1/1;border-radius:var(--radius-md);overflow:hidden;margin-bottom:8px;background:var(--bg-tertiary);border:1px solid var(--border-color);">
                <img src="${(p.images && p.images[0]) || p.image}" style="width:100%;height:100%;object-fit:cover;transition:transform 0.3s;display:block;" onmouseover="this.style.transform='scale(1.08)'" onmouseout="this.style.transform='scale(1)'">
            </div>
            <h4 style="font-size:0.72rem;font-weight:700;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-bottom:2px;color:var(--text-primary);">${p.name}</h4>
            <p style="color:var(--color-primary);font-size:0.75rem;font-weight:900;">৳${p.sellingPrice.toFixed(0)}</p>
        </div>
    `).join('');
}

function renderModalGallery(images) {
    if (!images || images.length === 0) {
        return `<div class="zoom-container" id="modalZoomContainer"><div class="w-full h-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500"><i class="fa-solid fa-image text-5xl"></i></div><div class="zoom-cursor" id="zoomCursor"></div></div>`;
    }

    return `
        <div class="zoom-container" id="modalZoomContainer">
             <img src="${images[0]}" class="zoom-image" id="mainModalImg" data-index="0">
             <div class="zoom-cursor" id="zoomCursor"></div>
        </div>
        <div class="absolute bottom-4 right-6 z-20 flex gap-2"></div>
        ${images.length > 1 ? `
            <button onclick="changeModalImageStep(-1)" class="absolute left-6 top-1/2 -translate-y-1/2 w-10 h-10 bg-slate-900/50 backdrop-blur-md rounded-full flex items-center justify-center text-white opacity-0 group-hover/modal-img:opacity-100 transition-all hover:bg-pink-500 z-20"><i class="fa-solid fa-chevron-left"></i></button>
            <button onclick="changeModalImageStep(1)" class="absolute right-6 top-1/2 -translate-y-1/2 w-10 h-10 bg-slate-900/50 backdrop-blur-md rounded-full flex items-center justify-center text-white opacity-0 group-hover/modal-img:opacity-100 transition-all hover:bg-pink-500 z-20"><i class="fa-solid fa-chevron-right"></i></button>
            <div class="thumbnails-grid">
                ${images.map((img, idx) => `<div class="thumbnail-item ${idx === 0 ? 'active' : ''}" data-idx="${idx}" onclick="changeModalImage(this, '${img}', ${idx})"><img src="${img}" alt="thumbnail"></div>`).join('')}
            </div>` : ''}
    `;
}

function clearVariantSelection() {
    const modal = document.getElementById('productModal');
    const productId = parseInt(modal.dataset.productId);
    const product = allProducts.find(p => p.id === productId);

    selectedVariantId = null;
    document.querySelectorAll('.variant-pill').forEach(btn => btn.classList.remove('selected'));
    document.getElementById('clearVariantBtn').classList.add('hidden');

    currentGalleryImages = product.images && Array.isArray(product.images) ? product.images : (product.image ? [product.image] : []);
    const galleryContainer = document.getElementById('modalGalleryContainer');
    if (galleryContainer) {
        galleryContainer.innerHTML = renderModalGallery(currentGalleryImages);
        initZoom();
    }
}

function selectVariant(el, variantId) {
    const productId = parseInt(document.getElementById('productModal').dataset.productId);
    const product = allProducts.find(p => p.id === productId);

    if (selectedVariantId === variantId) {
        clearVariantSelection();
        return;
    }

    document.querySelectorAll('.variant-pill').forEach(btn => btn.classList.remove('selected'));
    el.classList.add('selected');
    selectedVariantId = variantId;
    document.getElementById('clearVariantBtn').classList.remove('hidden');

    const variant = product.variants.find(v => v.id === variantId);
    if (variant && variant.images && Array.isArray(variant.images) && variant.images.length > 0) {
        currentGalleryImages = variant.images;
    } else {
        currentGalleryImages = product.images && Array.isArray(product.images) ? product.images : (product.image ? [product.image] : []);
    }

    const galleryContainer = document.getElementById('modalGalleryContainer');
    if (galleryContainer) {
        galleryContainer.innerHTML = renderModalGallery(currentGalleryImages);
        initZoom();
    }
}

function changeModalImage(el, imgSrc, idx) {
    const mainImg = document.getElementById('mainModalImg');
    if (!mainImg) return;

    document.querySelectorAll('.thumbnail-item').forEach(item => item.classList.remove('active'));
    if (el) el.classList.add('active');
    else {
        const targetThumb = document.querySelector(`.thumbnail-item[data-idx="${idx}"]`);
        if (targetThumb) targetThumb.classList.add('active');
    }

    mainImg.style.opacity = '0.5';
    setTimeout(() => {
        mainImg.src = imgSrc;
        mainImg.dataset.index = idx;
        mainImg.style.opacity = '1';
        mainImg.style.transformOrigin = 'center center';
    }, 100);
}

function changeModalImageStep(step) {
    const mainImg = document.getElementById('mainModalImg');
    if (!mainImg) return;
    const currentIndex = parseInt(mainImg.dataset.index || 0);
    const images = currentGalleryImages;
    let newIndex = currentIndex + step;
    if (newIndex < 0) newIndex = images.length - 1;
    if (newIndex >= images.length) newIndex = 0;
    changeModalImage(null, images[newIndex], newIndex);
}

function initZoom() {
    const container = document.getElementById('modalZoomContainer');
    const image = document.getElementById('mainModalImg');
    const cursor = document.getElementById('zoomCursor');
    if (!container || !image) return;
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
        container.style.cursor = 'default';
        return;
    }

    container.addEventListener('mousemove', (e) => {
        const rect = container.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const xPercent = (x / rect.width) * 100;
        const yPercent = (y / rect.height) * 100;
        image.style.transformOrigin = `${xPercent}% ${yPercent}%`;
        cursor.style.left = `${x - 75}px`;
        cursor.style.top = `${y - 75}px`;
    });
    container.addEventListener('mouseleave', () => {
        image.style.transformOrigin = 'center center';
    });
}

function closeProductModal() {
    document.getElementById('productModal').classList.add('hidden');
    document.body.style.overflow = 'auto';
}

// ============ CART LOGIC ============
function toggleCart() {
    const sidebar = document.getElementById('cartSidebar');
    const content = document.getElementById('cartContent');
    if (sidebar.classList.contains('hidden')) {
        sidebar.classList.remove('hidden');
        setTimeout(() => content.classList.add('cart-open'), 10);
    } else {
        content.classList.remove('cart-open');
        setTimeout(() => sidebar.classList.add('hidden'), 500);
    }
}

function addToCart(productId) {
    if (!selectedVariantId) {
        alert('Please select a variant first!');
        return;
    }
    const product = allProducts.find(p => p.id === productId);
    const variant = product.variants.find(v => v.id === selectedVariantId);
    const soldCount = allSales.filter(s => s.productId === productId && s.variantId === selectedVariantId).reduce((sum, s) => sum + s.quantity, 0);
    const remaining = variant.quantity - soldCount;
    const existing = cart.find(item => item.productId === productId && item.variantId === selectedVariantId);
    const currentQtyInCart = existing ? existing.qty : 0;

    if (currentQtyInCart + 1 > remaining) {
        alert(`Sorry, only ${remaining} units available for this variant.`);
        return;
    }
    if (existing) existing.qty += 1;
    else {
        cart.push({
            productId: product.id,
            productName: product.name,
            productImage: (product.images && product.images[0]) || product.image,
            price: product.sellingPrice,
            variantId: variant.id,
            variantLabel: `${variant.size} - ${variant.color}`,
            qty: 1
        });
    }
    updateCartUI();
    closeProductModal();
    toggleCart();
}

function removeFromCart(productId, variantId) {
    cart = cart.filter(item => !(item.productId === productId && item.variantId === variantId));
    updateCartUI();
}

function updateCartUI() {
    const container = document.getElementById('cartItems');
    const countEl = document.getElementById('cartCount');
    const totalEl = document.getElementById('cartTotal');
    const subtotalEl = document.getElementById('cartSubtotal');
    const discountEl = document.getElementById('cartDiscount');
    const discountRow = document.getElementById('discountRow');
    const checkoutBtn = document.getElementById('checkoutBtn');
    const tabBadge = document.getElementById('tabCartCount');

    if (cart.length === 0) {
        container.innerHTML = `<div class="text-center py-20 flex flex-col items-center justify-center"><div class="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center mb-6 text-slate-700"><i class="fa-solid fa-bag-shopping text-4xl"></i></div><p class="text-slate-400 font-medium">Your bag is empty. Let's find something you'll love!</p></div>`;
        if (countEl) countEl.classList.add('hidden');
        if (tabBadge) tabBadge.classList.add('hidden');
        if (totalEl) totalEl.textContent = '৳0.00';
        if (subtotalEl) subtotalEl.textContent = '৳0.00';
        if (checkoutBtn) checkoutBtn.disabled = true;
        return;
    }
    if (countEl) countEl.classList.remove('hidden');
    const totalQty = cart.reduce((sum, item) => sum + (parseInt(item.qty) || 0), 0);
    if (countEl) countEl.textContent = totalQty;
    if (tabBadge) {
        tabBadge.textContent = totalQty;
        tabBadge.classList.remove('hidden');
    }
    if (checkoutBtn) checkoutBtn.disabled = false;

    let subtotal = cart.reduce((sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.qty) || 0)), 0);
    let discount = 0;

    if (activePromo) {
        if (activePromo.type === 'percent') discount = subtotal * (activePromo.value / 100);
        else discount = activePromo.value;
    }

    let total = subtotal - discount;

    container.innerHTML = cart.map((item) => {
        return `
        <div style="display:flex;gap:12px;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-lg);background:var(--bg-secondary);position:relative;">
            <div style="width:68px;height:68px;border-radius:var(--radius-md);overflow:hidden;flex-shrink:0;">
                <img src="${item.productImage}" style="width:100%;height:100%;object-fit:cover;display:block;">
            </div>
            <div style="flex:1;min-width:0;">
                <h4 style="font-weight:700;font-size:0.85rem;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-bottom:3px;color:var(--text-primary);">${item.productName}</h4>
                <p style="font-size:0.72rem;color:var(--text-label);font-weight:600;margin-bottom:6px;">${item.variantLabel}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span style="color:var(--color-primary);font-weight:900;font-size:0.9rem;">৳${item.price.toFixed(0)}</span>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <span style="font-size:0.72rem;color:var(--text-secondary);">Qty: ${item.qty}</span>
                        <button onclick="removeFromCart(${item.productId}, ${item.variantId})" style="color:#ff2d55;background:none;border:none;cursor:pointer;padding:4px;font-size:0.8rem;">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');

    if (subtotalEl) subtotalEl.textContent = `৳${subtotal.toFixed(2)}`;
    if (totalEl) totalEl.textContent = `৳${total.toFixed(2)}`;

    if (discount > 0) {
        discountRow.classList.remove('hidden');
        discountEl.textContent = `-৳${discount.toFixed(2)}`;
    } else {
        discountRow.classList.add('hidden');
    }
}

function applyPromo() {
    const input = document.getElementById('promoInput').value.trim().toUpperCase();
    if (input === 'IMTISA10') {
        activePromo = { code: 'IMTISA10', type: 'percent', value: 10 };
        alert('Promo code applied! 10% discount added.');
    } else if (input === 'SAVE50') {
        activePromo = { code: 'SAVE50', type: 'fixed', value: 50 };
        alert('Promo code applied! ৳50 discount added.');
    } else {
        alert('Invalid promo code.');
        activePromo = null;
    }
    updateCartUI();
}

function toggleWishlist(productId) {
    const index = wishlist.indexOf(productId);
    if (index === -1) {
        wishlist.push(productId);
        // Show small toast or feedback
    } else {
        wishlist.splice(index, 1);
    }
    localStorage.setItem('imtisa_wishlist', JSON.stringify(wishlist));
    updateWishlistUI();
    renderProducts(document.getElementById('searchInput').value);

    // Update modal button if open
    const modalBtn = document.getElementById('modalWishBtn');
    if (modalBtn) {
        const active = wishlist.includes(productId);
        modalBtn.innerHTML = `<i class="fa-${active ? 'solid' : 'regular'} fa-heart"></i> ${active ? 'Wishlisted' : 'Wishlist'}`;
        if (active) modalBtn.classList.add('text-pink-500', 'bg-pink-500/10', 'border-pink-500/30');
        else modalBtn.classList.remove('text-pink-500', 'bg-pink-500/10', 'border-pink-500/30');
    }
}

function toggleWishlistModal() {
    const sidebar = document.getElementById('wishlistSidebar');
    const content = document.getElementById('wishlistContent');
    if (sidebar.classList.contains('hidden')) {
        sidebar.classList.remove('hidden');
        setTimeout(() => content.classList.add('cart-open'), 10);
    } else {
        content.classList.remove('cart-open');
        setTimeout(() => sidebar.classList.add('hidden'), 500);
    }
}

function updateWishlistUI() {
    const container = document.getElementById('wishlistItems');
    const countEl = document.getElementById('wishlistCount');
    const tabBadge = document.getElementById('tabWishlistCount');

    if (wishlist.length === 0) {
        container.innerHTML = `<div class="text-center py-20 flex flex-col items-center justify-center"><div class="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center mb-6 text-slate-700"><i class="fa-solid fa-heart text-4xl"></i></div><p class="text-slate-400 font-medium">Your wishlist is empty.</p></div>`;
        if (countEl) countEl.classList.add('hidden');
        if (tabBadge) tabBadge.classList.add('hidden');
        return;
    }

    if (countEl) countEl.classList.remove('hidden');
    if (countEl) countEl.textContent = wishlist.length;
    if (tabBadge) {
        tabBadge.textContent = wishlist.length;
        tabBadge.classList.remove('hidden');
    }

    const items = allProducts.filter(p => wishlist.includes(p.id));
    container.innerHTML = items.map(p => `
        <div style="display:flex;gap:12px;padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-lg);background:var(--bg-secondary);">
            <div style="width:68px;height:68px;border-radius:var(--radius-md);overflow:hidden;flex-shrink:0;cursor:pointer;" onclick="openProductModal(${p.id})">
                <img src="${(p.images && p.images[0]) || p.image}" style="width:100%;height:100%;object-fit:cover;display:block;">
            </div>
            <div style="flex:1;min-width:0;">
                <h4 style="font-weight:700;font-size:0.85rem;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-bottom:3px;color:var(--text-primary);">${p.name}</h4>
                <p style="color:var(--color-primary);font-weight:900;font-size:0.9rem;margin-bottom:8px;">৳${p.sellingPrice.toFixed(0)}</p>
                <div style="display:flex;gap:8px;">
                    <button onclick="openProductModal(${p.id})" style="font-size:11px;font-weight:700;padding:5px 12px;background:var(--bg-tertiary);border:1px solid var(--border-color);border-radius:var(--radius-sm);color:var(--text-primary);cursor:pointer;">View</button>
                    <button onclick="toggleWishlist(${p.id})" style="font-size:11px;font-weight:700;padding:5px 12px;background:rgba(255,45,85,0.1);border:1px solid rgba(255,45,85,0.2);border-radius:var(--radius-sm);color:#ff2d55;cursor:pointer;">Remove</button>
                </div>
            </div>
        </div>
    `).join('');
}

function openTrackingModal() {
    document.getElementById('trackingModal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeTrackingModal() {
    document.getElementById('trackingModal').classList.add('hidden');
    document.body.style.overflow = 'auto';
    document.getElementById('trackingResult').classList.add('hidden');
}

function trackOrder() {
    const phone = document.getElementById('trackingPhone').value.trim();
    if (!phone) return alert('Please enter your phone number');

    const resultDiv = document.getElementById('trackingResult');
    resultDiv.innerHTML = `<div class="flex items-center gap-3 text-slate-400"><i class="fa-solid fa-spinner animate-spin"></i> Checking our records...</div>`;
    resultDiv.classList.remove('hidden');

    db.ref(syncKey + '/web_orders').once('value').then(snap => {
        const orders = snap.val() ? Object.values(snap.val()) : [];
        const myOrders = orders.filter(o => o.customer.phone === phone).sort((a, b) => b.timestamp - a.timestamp);

        if (myOrders.length === 0) {
            resultDiv.innerHTML = `<div class="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">No orders found for this number.</div>`;
        } else {
            resultDiv.innerHTML = myOrders.map(o => `
                <div class="p-4 bg-slate-800 border border-slate-700 rounded-xl mb-3">
                    <div class="flex justify-between items-center mb-2">
                        <span class="text-[10px] font-bold text-slate-500 uppercase">Order #${o.id.toString().slice(-6)}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${o.status === 'Delivered' ? 'bg-green-500/10 text-green-500' : 'bg-yellow-500/10 text-yellow-500'}">${o.status}</span>
                    </div>
                    <p class="text-sm font-bold mb-1">${o.items.map(i => i.productName).join(', ')}</p>
                    <p class="text-xs text-slate-400">Total: ৳${o.total.toFixed(0)} | ${new Date(o.timestamp).toLocaleDateString()}</p>
                </div>
            `).join('');
        }
    });
}

function subscribeNewsletter() {
    const emailInput = document.getElementById('newsletterEmail');
    const email = emailInput.value.trim();
    if (!email || !email.includes('@')) return alert('Please enter a valid email address.');

    // Save to Firebase
    db.ref(syncKey + '/subscribers').push({
        email: email,
        timestamp: firebase.database.ServerValue.TIMESTAMP
    }).then(() => {
        alert('Successfully Subscribed! You will receive our latest updates automatically.');
        emailInput.value = '';
    }).catch(err => {
        console.error(err);
        alert('Subscription failed. Please try again later.');
    });
}

function showCheckoutForm() {
    const modal = document.getElementById('checkoutModal');
    const summaryCount = document.getElementById('summaryCount');
    const summaryTotal = document.getElementById('summaryTotal');
    const count = cart.reduce((sum, item) => sum + item.qty, 0);
    const total = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    summaryCount.textContent = `${count} item${count > 1 ? 's' : ''}`;
    summaryTotal.textContent = `৳${total.toFixed(2)}`;
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeCheckoutModal() {
    document.getElementById('checkoutModal').classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function submitOrder() {
    const name = document.getElementById('custName').value;
    const phone = document.getElementById('custPhone').value;
    const address = document.getElementById('custAddress').value;
    const total = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const order = { id: Date.now(), customer: { name, phone, address }, items: cart, total: total, status: 'Pending', timestamp: firebase.database.ServerValue.TIMESTAMP };
    db.ref(syncKey + '/web_orders').push(order).then(() => {
        cart = [];
        updateCartUI();
        closeCheckoutModal();
        toggleCart();
        document.getElementById('checkoutForm').reset();
        document.getElementById('successModal').classList.remove('hidden');
    }).catch(err => { console.error(err); alert('Failed to place order. Please try again.'); });
}

function closeSuccessModal() { document.getElementById('successModal').classList.add('hidden'); }

function applyTheme() {
    const body = document.body;
    if (theme === 'light') {
        body.setAttribute('data-theme', 'light');
    } else {
        body.removeAttribute('data-theme');
    }

    // Safely update theme-specific elements if they exist
    const icon = document.getElementById('themeIcon');
    if (icon) {
        if (theme === 'light') {
            icon.classList.replace('fa-moon', 'fa-sun');
        } else {
            icon.classList.replace('fa-sun', 'fa-moon');
        }
    }

    const nav = document.getElementById('mainNav');
    if (nav) {
        if (theme === 'light') {
            nav.classList.add('bg-white/80', 'border-slate-200');
            nav.classList.remove('bg-slate-900/80', 'border-slate-800');
        } else {
            nav.classList.add('bg-slate-900/80', 'border-slate-800');
            nav.classList.remove('bg-white/80', 'border-slate-200');
        }
    }

    const navSubtitle = document.getElementById('navSubtitle');
    if (navSubtitle) {
        if (theme === 'light') {
            navSubtitle.classList.replace('text-slate-400', 'text-slate-500');
        } else {
            navSubtitle.classList.replace('text-slate-500', 'text-slate-400');
        }
    }

    const cartBtn = document.getElementById('cartBtn');
    if (cartBtn) {
        if (theme === 'light') {
            cartBtn.classList.replace('hover:bg-slate-800', 'hover:bg-slate-100');
        } else {
            cartBtn.classList.replace('hover:bg-slate-100', 'hover:bg-slate-800');
        }
    }

    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn) {
        if (theme === 'light') {
            themeBtn.classList.replace('hover:bg-slate-800', 'hover:bg-slate-100');
        } else {
            themeBtn.classList.replace('hover:bg-slate-100', 'hover:bg-slate-800');
        }
    }
}

function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('imtisa_theme', theme);
    applyTheme();
}

function shareProduct(productId) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;

    if (navigator.share) {
        navigator.share({
            title: product.name,
            text: 'Check out this product on iMtisa!',
            url: window.location.href
        }).catch(err => {
            console.error('Error sharing:', err);
        });
    } else {
        // Fallback: Copy link to clipboard
        const url = window.location.href;
        navigator.clipboard.writeText(url).then(() => {
            alert('Product link copied to clipboard!');
        });
    }
}

// ============ INFORMATION MODALS ============
function showInfo(type) {
    const modal = document.getElementById('infoModal');
    const title = document.getElementById('infoTitle');
    const body = document.getElementById('infoBody');
    if (!modal || !title || !body) return;

    let content = '';
    switch (type) {
        case 'about':
            title.textContent = 'About iMtisa';
            content = `
                <p>Welcome to <strong>iMtisa</strong>, your ultimate destination for premium fashion that blends elegance with modern aesthetics.</p>
                <p>"Grab the beauty, make it trend girls!" is not just our bio, it's our mission. We believe that every woman deserves to wear fabrics that make her feel confident and beautiful.</p>
                <p>Our collection is carefully curated from premium sources to ensure that you get the highest quality materials and designs that are always on-trend.</p>
            `;
            break;
        case 'shipping':
            title.textContent = 'Shipping Policy';
            content = `
                <p>Our shipping charges and delivery methods are <strong>to be discussed</strong> during the order confirmation process.</p>
                <p>Once you place an order, our team will contact you via WhatsApp or phone to finalize the most convenient shipping option for you.</p>
            `;
            break;
        case 'return':
            title.textContent = 'Return & Exchange';
            content = `
                <p>Your satisfaction is our priority. If you're not happy with your purchase, we're here to help:</p>
                <ul class="list-disc pl-5 space-y-2">
                    <li><strong>7-Day Window:</strong> Returns or exchanges are accepted within 7 days of delivery.</li>
                    <li><strong>Condition:</strong> Items must be unworn, unwashed, and have original tags attached.</li>
                    <li><strong>Process:</strong> Contact us on WhatsApp with your order details to initiate a return.</li>
                </ul>
            `;
            break;
        case 'terms':
            title.textContent = 'Terms & Conditions';
            content = `
                <p>By shopping with iMtisa, you agree to our terms:</p>
                <ul class="list-disc pl-5 space-y-2">
                    <li>All prices are inclusive of applicable taxes.</li>
                    <li>Order confirmation depends on product availability.</li>
                    <li>Your personal information is stored securely for order processing and will never be shared.</li>
                    <li>We reserve the right to cancel orders in case of stock errors or payment issues.</li>
                </ul>
            `;
            break;
    }

    body.innerHTML = content;
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeInfoModal() {
    const modal = document.getElementById('infoModal');
    if (modal) modal.classList.add('hidden');
    document.body.style.overflow = '';
}

// Refresh AOS when content changes
function refreshAOS() {
    if (window.AOS) {
        AOS.refresh();
    }
}
