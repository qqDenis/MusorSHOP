const THEME_STORAGE_KEY = "musorshop_theme";
const CART_STORAGE_KEY = "musorshop_cart";
const FAVORITES_STORAGE_KEY = "musorshop_favorites";
const DRAFT_ORDER_KEY = "musorshop_order_draft";

const themeToggleBtn = document.getElementById("themeToggleBtn");
const root = document.documentElement;

function applyTheme(themeName) {
    const themeIcon = themeToggleBtn?.querySelector(".theme-icon");
    const themeText = themeToggleBtn?.querySelector(".theme-text");

    if (themeName === "dark") {
        root.classList.add("dark-theme");
        if (themeIcon) themeIcon.textContent = "🌞";
        if (themeText) themeText.textContent = "Світла тема";
    } else {
        root.classList.remove("dark-theme");
        if (themeIcon) themeIcon.textContent = "🌙";
        if (themeText) themeText.textContent = "Темна тема";
    }
}

function initTheme() {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);

    if (savedTheme) {
        applyTheme(savedTheme);
    } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        applyTheme(prefersDark ? "dark" : "light");
    }
}

if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
        const isCurrentlyDark = root.classList.contains("dark-theme");
        const newTheme = isCurrentlyDark ? "light" : "dark";

        applyTheme(newTheme);
        localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    });
}

initTheme();

function loadCartFromStorage() {
    const rawData = localStorage.getItem(CART_STORAGE_KEY);
    if (!rawData) return [];

    try {
        const parsedCart = JSON.parse(rawData);
        if (Array.isArray(parsedCart)) {
            return parsedCart;
        }
        return [];
    } catch (error) {
        console.error("Помилка парсингу кошика з localStorage:", error);
        localStorage.removeItem(CART_STORAGE_KEY);
        return [];
    }
}

function saveCartToStorage() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
        console.error("Помилка збереження кошика у Web Storage:", error);
    }
}

function loadFavoritesFromStorage() {
    try {
        const rawData = localStorage.getItem(FAVORITES_STORAGE_KEY);
        const parsed = rawData ? JSON.parse(rawData) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.error("Помилка завантаження Favorites:", error);
        return [];
    }
}

function saveFavoritesToStorage() {
    try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteProductIds));
    } catch (error) {
        console.error("Помилка збереження Favorites:", error);
    }
}

let globalStoreProducts = [];
let cart = loadCartFromStorage();
let favoriteProductIds = loadFavoritesFromStorage();

const CATALOG_DEFAULTS = Object.freeze({
    q: "",
    category: "all",
    sort: "default",
    page: 1
});

const ALLOWED_SORTS = ["default", "price_asc", "price_desc", "title_asc", "rating_desc"];
const PRODUCTS_PER_PAGE = 6;
const MAX_QUERY_LENGTH = 50;

let catalogState = { ...CATALOG_DEFAULTS };

const searchInput = document.getElementById("searchInput");
const categorySelect = document.getElementById("categorySelect");
const sortSelect = document.getElementById("sortSelect");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
const shareLinkBtn = document.getElementById("shareLinkBtn");
const paginationContainer = document.getElementById("pagination");
const catalogInfo = document.getElementById("catalogInfo");

function readStateFromURL() {
    const params = new URLSearchParams(window.location.search);

    const q = (params.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
    const category = params.get("category") || CATALOG_DEFAULTS.category;

    const rawSort = params.get("sort");
    const sort = ALLOWED_SORTS.includes(rawSort) ? rawSort : CATALOG_DEFAULTS.sort;

    const rawPage = Number.parseInt(params.get("page"), 10);
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : CATALOG_DEFAULTS.page;

    return { q, category, sort, page };
}

function getAvailableCategories(products) {
    return [...new Set(products.map(product => product.category))];
}

function validateCategory(category) {
    const categories = getAvailableCategories(globalStoreProducts);
    return categories.includes(category) ? category : CATALOG_DEFAULTS.category;
}

function buildCatalogURL(state) {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();

    if (state.q) params.set("q", state.q);
    if (state.category !== CATALOG_DEFAULTS.category) params.set("category", state.category);
    if (state.sort !== CATALOG_DEFAULTS.sort) params.set("sort", state.sort);
    if (state.page !== CATALOG_DEFAULTS.page) params.set("page", String(state.page));

    url.search = params.toString();
    return url;
}

function syncURL(mode = "push") {
    const newURL = buildCatalogURL(catalogState);

    if (newURL.href === window.location.href) return;

    const stateSnapshot = { ...catalogState };

    if (mode === "replace") {
        history.replaceState(stateSnapshot, "", newURL);
    } else {
        history.pushState(stateSnapshot, "", newURL);
    }
}

function filterProducts(products, { q, category }) {
    const normalizedQuery = q.toLowerCase();

    return products.filter(product => {
        const matchesQuery = product.title.toLowerCase().includes(normalizedQuery);
        const matchesCategory = category === "all" || product.category === category;
        return matchesQuery && matchesCategory;
    });
}

function sortProducts(products, sort) {
    const sorted = [...products];

    switch (sort) {
        case "price_asc":
            return sorted.sort((a, b) => a.price - b.price);
        case "price_desc":
            return sorted.sort((a, b) => b.price - a.price);
        case "title_asc":
            return sorted.sort((a, b) => a.title.localeCompare(b.title));
        case "rating_desc":
            return sorted.sort((a, b) => (b.rating?.rate ?? 0) - (a.rating?.rate ?? 0));
        default:
            return sorted;
    }
}

function paginateProducts(products, page, perPage) {
    const totalItems = products.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / perPage));

    const currentPage = Math.min(Math.max(page, 1), totalPages);

    const startIndex = (currentPage - 1) * perPage;
    const endIndex = startIndex + perPage;

    return {
        items: products.slice(startIndex, endIndex),
        totalItems,
        totalPages,
        currentPage,
        startIndex
    };
}

function updateCatalog(historyMode = null) {
    const filtered = filterProducts(globalStoreProducts, catalogState);
    const sorted = sortProducts(filtered, catalogState.sort);
    const { items, totalItems, totalPages, currentPage, startIndex } =
        paginateProducts(sorted, catalogState.page, PRODUCTS_PER_PAGE);

    if (currentPage !== catalogState.page) {
        catalogState.page = currentPage;
        historyMode = historyMode || "replace";
    }

    renderProducts(items);
    renderPagination(currentPage, totalPages);
    renderCatalogInfo(totalItems, startIndex, items.length);

    if (historyMode) {
        syncURL(historyMode);
    }
}

function renderCatalogInfo(totalItems, startIndex, shownCount) {
    if (!catalogInfo) return;

    if (totalItems === 0) {
        catalogInfo.textContent = catalogState.q
            ? `За запитом «${catalogState.q}» нічого не знайдено`
            : "У цій категорії поки немає товарів";
        return;
    }

    const from = startIndex + 1;
    const to = startIndex + shownCount;
    catalogInfo.textContent = `Показано ${from}-${to} з ${totalItems} товарів`;
}

function renderPagination(currentPage, totalPages) {
    if (!paginationContainer) return;

    if (totalPages <= 1) {
        paginationContainer.innerHTML = "";
        return;
    }

    const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1);

    paginationContainer.innerHTML = `
        <button class="page-btn" data-page="${currentPage - 1}"
            ${currentPage === 1 ? "disabled" : ""} aria-label="Попередня сторінка"></button>

        ${pageNumbers.map(number => `
            <button class="page-btn ${number === currentPage ? "is-active" : ""}"
                data-page="${number}"
                ${number === currentPage ? 'aria-current="page"' : ""}>${number}</button>
        `).join("")}

        <button class="page-btn" data-page="${currentPage + 1}"
            ${currentPage === totalPages ? "disabled" : ""} aria-label="Наступна сторінка"></button>
    `;
}

if (paginationContainer) {
    paginationContainer.addEventListener("click", (event) => {
        const button = event.target.closest(".page-btn");
        if (!button || button.disabled) return;

        const targetPage = Number(button.dataset.page);
        if (targetPage === catalogState.page) return;

        catalogState.page = targetPage;
        updateCatalog("push");

        document.querySelector(".catalog-toolbar")?.scrollIntoView({ behavior: "smooth" });
    });
}

function debounce(callback, delay = 300) {
    let timerId = null;
    return (...args) => {
        clearTimeout(timerId);
        timerId = setTimeout(() => callback(...args), delay);
    };
}

function applyStateToControls() {
    if (searchInput) searchInput.value = catalogState.q;
    if (categorySelect) categorySelect.value = catalogState.category;
    if (sortSelect) sortSelect.value = catalogState.sort;
}

if (searchInput) {
    const handleSearch = debounce((value) => {
        catalogState.q = value.trim().slice(0, MAX_QUERY_LENGTH);
        catalogState.page = 1;
        updateCatalog("replace");
    }, 300);

    searchInput.addEventListener("input", (event) => handleSearch(event.target.value));
}

if (categorySelect) {
    categorySelect.addEventListener("change", (event) => {
        catalogState.category = event.target.value;
        catalogState.page = 1;
        updateCatalog("push");
    });
}

if (sortSelect) {
    sortSelect.addEventListener("change", (event) => {
        catalogState.sort = event.target.value;
        catalogState.page = 1;
        updateCatalog("push");
    });
}

if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", () => {
        catalogState = { ...CATALOG_DEFAULTS };
        applyStateToControls();
        updateCatalog("push");
    });
}

window.addEventListener("popstate", (event) => {
    console.log("popstate -> history.state:", event.state);

    catalogState = readStateFromURL();
    catalogState.category = validateCategory(catalogState.category);

    applyStateToControls();
    updateCatalog();
});

function populateCategorySelect(products) {
    if (!categorySelect) return;

    const categories = getAvailableCategories(products);

    categorySelect.innerHTML = '<option value="all">Усі категорії</option>';

    categories.forEach(category => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category.charAt(0).toUpperCase() + category.slice(1);
        categorySelect.appendChild(option);
    });
}

if (shareLinkBtn) {
    shareLinkBtn.addEventListener("click", async () => {
        const originalText = shareLinkBtn.textContent;

        try {
            await navigator.clipboard.writeText(window.location.href);
            shareLinkBtn.textContent = "✅ Скопійовано";
        } catch (error) {
            console.error("Не вдалося скопіювати посилання:", error);
            window.prompt("Скопіюйте посилання вручну:", window.location.href);
        }

        setTimeout(() => {
            shareLinkBtn.textContent = originalText;
        }, 2000);
    });
}

const container = document.querySelector(".products-grid");

async function fetchProducts() {
    try {
        const response = await fetch("https://fakestoreapi.com/products");

        if (!response.ok) {
            throw new Error(`HTTP помилка: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("Помилка завантаження товарів:", error.message);
        throw error;
    }
}

function renderProducts(products) {
    if (!container) return;

    if (!products || products.length === 0) {
        container.innerHTML = '<p class="no-products">Товарів не знайдено</p>';
        return;
    }

    container.innerHTML = products.map(product => `
        <article class="product-card" draggable="true" data-id="${product.id}">
            <div class="img-wrapper">
                <img src="${product.image}" alt="${product.title}" class="product-img" draggable="false">
            </div>
            <h3 class="product-title">${product.title}</h3>
            <p class="product-desc">${product.description}</p>
            <span class="product-price">$${product.price}</span>
            <button class="btn-buy" data-id="${product.id}">Купити</button>
        </article>
    `).join("");
}

async function initShop() {
    const loader = document.getElementById("loader");

    if (loader) loader.classList.remove("hidden");
    if (container) container.innerHTML = "";

    try {
        const data = await fetchProducts();
        globalStoreProducts = data;

        if (loader) loader.classList.add("hidden");

        populateCategorySelect(globalStoreProducts);

        catalogState = readStateFromURL();
        catalogState.category = validateCategory(catalogState.category);

        applyStateToControls();

        updateCatalog("replace");

        renderFavoritesZone();
        renderCartItems();
    } catch (error) {
        if (loader) loader.classList.add("hidden");
        if (container) container.innerHTML = `<p style="color: red; text-align: center;">Помилка: ${error.message}</p>`;
    }
}

initShop();

function addToCart(productId) {
    const product = globalStoreProducts.find(p => p.id === productId);
    if (!product) return;

    const itemInCart = cart.find(item => item.id === productId);

    if (itemInCart) {
        itemInCart.quantity = itemInCart.quantity + 1;
    } else {
        cart.push({
            id: product.id,
            title: product.title,
            price: product.price,
            image: product.image,
            quantity: 1
        });
    }

    saveCartToStorage();
    updateCartSummary();
}

function decreaseFromCart(productId) {
    const index = cart.findIndex(item => item.id === productId);
    if (index === -1) return;

    cart[index].quantity = cart[index].quantity - 1;
    if (cart[index].quantity <= 0) {
        cart.splice(index, 1);
    }

    saveCartToStorage();
    updateCartSummary();
}

function clearCart() {
    cart.length = 0;
    localStorage.removeItem(CART_STORAGE_KEY);
    updateCartSummary();
}

function calculateTotal() {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function updateCartSummary() {
    const totalItems = cart.reduce((total, item) => total + item.quantity, 0);
    const subtotalSum = calculateTotal();

    const cartBadge = document.querySelector(".cart-counter");
    const modalTotalElement = document.getElementById("cartTotalSum");

    if (cartBadge) cartBadge.textContent = totalItems;
    if (modalTotalElement) modalTotalElement.textContent = subtotalSum.toFixed(2);

    renderCartItems();

    return subtotalSum;
}

const cartButton = document.querySelector(".btn-cart");
const cartOverlay = document.getElementById("cartOverlay");
const closeBtn = document.getElementById("closeCartBtn");
const cartItemsContainer = document.getElementById("cartItemsContainer");

function openCartModal() {
    cartOverlay.classList.remove("hidden");
    updateCartSummary();
}

function closeCartModal() {
    cartOverlay.classList.add("hidden");
}

function renderCartItems() {
    if (!cartItemsContainer) return;

    if (cart.length === 0) {
        cartItemsContainer.innerHTML = "<p>Кошик порожній.</p>";
        return;
    }

    cartItemsContainer.innerHTML = cart.map(item => {
        const product = globalStoreProducts.find(p => p.id === item.id);
        const image = item.image || (product ? product.image : "");

        return `
            <div class="cart-item">
                ${image ? `<img src="${image}" alt="${item.title}">` : ""}
                <div class="cart-item-info">
                    <div class="cart-item-title">${item.title}</div>
                    <div class="cart-item-price">$${item.price} × ${item.quantity}</div>
                </div>
                <div class="qty-controls">
                    <button data-action="minus" data-id="${item.id}">−</button>
                    <span>${item.quantity}</span>
                    <button data-action="plus" data-id="${item.id}">+</button>
                </div>
            </div>
        `;
    }).join("");
}

cartButton.addEventListener("click", openCartModal);
closeBtn.addEventListener("click", closeCartModal);

cartOverlay.addEventListener("click", (event) => {
    if (event.target === cartOverlay) {
        closeCartModal();
    }
});

cartItemsContainer.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const id = Number(btn.dataset.id);
    if (btn.dataset.action === "plus") {
        addToCart(id);
    } else if (btn.dataset.action === "minus") {
        decreaseFromCart(id);
    }
});

container.addEventListener("click", (event) => {
    if (event.target.classList.contains("btn-buy")) {
        addToCart(Number(event.target.dataset.id));
    }
});

container.addEventListener("dragstart", (event) => {
    const card = event.target.closest(".product-card");
    if (card) {
        event.dataTransfer.setData("text/plain", card.dataset.id);
        card.classList.add("dragging");
    }
});

container.addEventListener("dragend", (event) => {
    const card = event.target.closest(".product-card");
    if (card) {
        card.classList.remove("dragging");
    }
});

const favoritesZone = document.getElementById("favoritesZone");

function renderFavoritesZone() {
    if (!favoritesZone) return;

    if (favoriteProductIds.length === 0) {
        favoritesZone.innerHTML = `
            <h3>Улюблені товари</h3>
            <p class="empty-fav">Перетягніть сюди товари, щоб додати їх у список улюблених.</p>
        `;
        return;
    }

    const itemsHtml = favoriteProductIds.map(id => {
        const product = globalStoreProducts.find(p => p.id === id);
        const title = product ? product.title.substring(0, 24) + "..." : `Товар #${id}`;

        return `
            <div class="fav-item" data-id="${id}" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span>${title}</span>
                <button class="btn-remove-fav" data-id="${id}" aria-label="Видалити з улюбленого"
                        style="border:none; background:none; cursor:pointer; color:red;">&times;</button>
            </div>
        `;
    }).join("");

    favoritesZone.innerHTML = `
        <h3>Улюблені товари (${favoriteProductIds.length})</h3>
        ${itemsHtml}
    `;
}

favoritesZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    favoritesZone.classList.add("drag-over");
});

favoritesZone.addEventListener("dragleave", () => {
    favoritesZone.classList.remove("drag-over");
});

favoritesZone.addEventListener("drop", (event) => {
    event.preventDefault();
    favoritesZone.classList.remove("drag-over");

    const rawId = event.dataTransfer.getData("text/plain");
    if (!/^\d+$/.test(rawId)) return;

    const productId = Number(rawId);

    if (!favoriteProductIds.includes(productId)) {
        favoriteProductIds.push(productId);
        saveFavoritesToStorage();
        renderFavoritesZone();
    }
});

favoritesZone.addEventListener("click", (event) => {
    const removeBtn = event.target.closest(".btn-remove-fav");
    if (!removeBtn) return;

    const idToRemove = Number(removeBtn.dataset.id);
    favoriteProductIds = favoriteProductIds.filter(id => id !== idToRemove);
    saveFavoritesToStorage();
    renderFavoritesZone();
});

function validateCheckoutForm(name, phone, email) {
    let isValid = true;

    document.getElementById("nameError").textContent = "";
    document.getElementById("phoneError").textContent = "";
    document.getElementById("emailError").textContent = "";

    const words = name.split(" ").filter(Boolean);
    if (words.length < 2 || name.length < 5) {
        document.getElementById("nameError").textContent = "Введіть повне ім'я та прізвище (щонайменше 2 слова).";
        isValid = false;
    }

    const phonePattern = /^\+?380\d{9}$/;
    if (!phonePattern.test(phone)) {
        document.getElementById("phoneError").textContent = "Введіть коректний номер у форматі +380XXXXXXXXX.";
        isValid = false;
    }

    const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailPattern.test(email)) {
        document.getElementById("emailError").textContent = "Введіть дійсну поштову адресу (наприклад, user@mail.com).";
        isValid = false;
    }

    return isValid;
}

const orderForm = document.getElementById("checkoutOrderForm");

function completeCheckoutProcess(name, phone, email, promo) {
    if (cart.length === 0) {
        alert("Ваш кошик порожній! Спочатку додайте товари до кошика.");
        return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    let discountPercent = 0;
    if (promo === "SALE10") {
        discountPercent = 10;
    } else if (promo) {
        alert("Невірний промокод, знижку не застосовано.");
    }

    const discountAmount = Math.round(subtotal * discountPercent) / 100;
    const finalAmount = Math.max(0, subtotal - discountAmount);

    const orderData = {
        customer: { name, phone, email },
        items: cart.map(item => ({
            id: item.id,
            title: item.title,
            quantity: item.quantity,
            price: item.price,
            cost: Number((item.price * item.quantity).toFixed(2))
        })),
        promoCode: promo || null,
        discountAmount: Number(discountAmount.toFixed(2)),
        totalToPay: Number(finalAmount.toFixed(2)),
        createdAt: new Date().toISOString()
    };

    console.log("Замовлення сформовано (JSON Payload):", orderData);
    alert(`Дякуємо, ${name}! Замовлення на суму $${finalAmount.toFixed(2)} успішно прийнято.`);

    clearCart();
    orderForm.reset();
    sessionStorage.removeItem(DRAFT_ORDER_KEY);

    closeCartModal();
}

if (orderForm) {
    orderForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const formData = new FormData(orderForm);

        const rawName = formData.get("clientName") || "";
        const rawPhone = formData.get("clientPhone") || "";
        const rawEmail = formData.get("clientEmail") || "";
        const rawPromo = formData.get("orderPromo") || "";

        const cleanName = rawName.trim().replace(/\s+/g, " ");
        const cleanPhone = rawPhone.replaceAll(/[\s()\-]/g, "");
        const cleanEmail = rawEmail.trim().toLowerCase();
        const cleanPromo = rawPromo.trim().toUpperCase();

        const isFormValid = validateCheckoutForm(cleanName, cleanPhone, cleanEmail);
        if (!isFormValid) {
            return;
        }

        completeCheckoutProcess(cleanName, cleanPhone, cleanEmail, cleanPromo);
    });
}

function saveOrderFormDraft() {
    if (!orderForm) return;

    const draftData = {
        clientName: document.getElementById("clientName")?.value || "",
        clientPhone: document.getElementById("clientPhone")?.value || "",
        clientEmail: document.getElementById("clientEmail")?.value || "",
        orderPromo: document.getElementById("orderPromo")?.value || ""
    };

    try {
        sessionStorage.setItem(DRAFT_ORDER_KEY, JSON.stringify(draftData));
    } catch (error) {
        console.error("Помилка збереження чернетки замовлення:", error);
    }
}

function restoreOrderFormDraft() {
    const rawDraft = sessionStorage.getItem(DRAFT_ORDER_KEY);
    if (!rawDraft || !orderForm) return;

    try {
        const draft = JSON.parse(rawDraft);

        if (draft.clientName) document.getElementById("clientName").value = draft.clientName;
        if (draft.clientPhone) document.getElementById("clientPhone").value = draft.clientPhone;
        if (draft.clientEmail) document.getElementById("clientEmail").value = draft.clientEmail;
        if (draft.orderPromo) document.getElementById("orderPromo").value = draft.orderPromo;
    } catch (error) {
        console.error("Помилка відновлення чернетки замовлення:", error);
    }
}

if (orderForm) {
    orderForm.addEventListener("input", saveOrderFormDraft);
}

window.addEventListener("storage", (event) => {
    if (event.key === CART_STORAGE_KEY) {
        console.log("Виявлено зміну кошика в сусідній вкладці!");
        cart = loadCartFromStorage();
        updateCartSummary();
    }

    if (event.key === THEME_STORAGE_KEY) {
        applyTheme(event.newValue || "light");
    }

    if (event.key === FAVORITES_STORAGE_KEY) {
        favoriteProductIds = loadFavoritesFromStorage();
        renderFavoritesZone();
    }
});

restoreOrderFormDraft();
renderFavoritesZone();
updateCartSummary();