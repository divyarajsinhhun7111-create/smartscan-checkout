import { db, auth } from "./firebase.js";

console.log("SmartScan Firebase Connected!");
const products = [
  { id: 1, name: "Fresh Milk", detail: "500 ml", price: 35, icon: "🥛" },
  { id: 2, name: "Cookies", detail: "Family pack", price: 60, icon: "🍪" },
  { id: 3, name: "Chocolate", detail: "Classic", price: 40, icon: "🍫" },
  { id: 4, name: "Potato Chips", detail: "Classic salted", price: 20, icon: "🥔" },
  { id: 5, name: "Orange Juice", detail: "1 litre", price: 90, icon: "🧃" },
  { id: 6, name: "Bread", detail: "Whole wheat", price: 45, icon: "🍞" }
];

let cart = [];

const startBtn = document.getElementById("startBtn");
const shopPanel = document.getElementById("shopPanel");
const backBtn = document.getElementById("backBtn");
const productList = document.getElementById("productList");
const cartItems = document.getElementById("cartItems");
const cartCount = document.getElementById("cartCount");
const cartTotal = document.getElementById("cartTotal");
const billBtn = document.getElementById("billBtn");
const billResult = document.getElementById("billResult");

function formatRupees(amount) {
  return "₹" + amount.toLocaleString("en-IN");
}

function renderProducts() {
  productList.innerHTML = products.map(product => `
    <div class="shop-product">
      <span class="product-icon">${product.icon}</span>
      <div class="shop-product-info">
        <b>${product.name}</b>
        <small>${product.detail} · ${formatRupees(product.price)}</small>
      </div>
      <button data-add="${product.id}">+ Add</button>
    </div>
  `).join("");
}

function addToCart(productId) {
  const product = products.find(item => item.id === productId);
  if (!product) return;

  const existing = cart.find(item => item.id === productId);

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ ...product, quantity: 1 });
  }

  billResult.hidden = true;
  renderCart();
}

function changeQuantity(productId, change) {
  const item = cart.find(product => product.id === productId);
  if (!item) return;

  item.quantity += change;

  if (item.quantity <= 0) {
    cart = cart.filter(product => product.id !== productId);
  }

  billResult.hidden = true;
  renderCart();
}

function renderCart() {
  const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  cartCount.textContent = `${totalQuantity} ${totalQuantity === 1 ? "item" : "items"}`;
  cartTotal.textContent = formatRupees(total);

  if (cart.length === 0) {
    cartItems.innerHTML = '<p class="empty-cart">Your cart is empty. Add a product to begin.</p>';
    return;
  }

  cartItems.innerHTML = cart.map(item => `
    <div class="cart-row">
      <span>${item.icon} ${item.name} × ${item.quantity}</span>
      <span>
        ${formatRupees(item.price * item.quantity)}
        <button data-change="${item.id}" data-amount="-1" aria-label="Remove one">−</button>
        <button data-change="${item.id}" data-amount="1" aria-label="Add one">+</button>
      </span>
    </div>
  `).join("");
}

startBtn.addEventListener("click", () => {
  shopPanel.classList.add("visible");
  shopPanel.scrollIntoView({ behavior: "smooth", block: "start" });
});

backBtn.addEventListener("click", () => {
  shopPanel.classList.remove("visible");
  document.querySelector(".hero").scrollIntoView({ behavior: "smooth" });
});

productList.addEventListener("click", event => {
  const button = event.target.closest("[data-add]");
  if (button) addToCart(Number(button.dataset.add));
});

cartItems.addEventListener("click", event => {
  const button = event.target.closest("[data-change]");
  if (button) {
    changeQuantity(Number(button.dataset.change), Number(button.dataset.amount));
  }
});

billBtn.addEventListener("click", () => {
  if (cart.length === 0) {
    billResult.hidden = false;
    billResult.innerHTML = `
      <h3>Your cart is empty</h3>
      <p>Please add at least one product before viewing the demo bill.</p>
    `;
    return;
  }

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const invoiceNumber = "DEMO-" + Date.now().toString().slice(-6);

  billResult.hidden = false;
  billResult.innerHTML = `
    <h3>✓ Demo Bill Created</h3>
    <p>Invoice: ${invoiceNumber}</p>
    ${cart.map(item => `
      <p>${item.name} × ${item.quantity} — ${formatRupees(item.price * item.quantity)}</p>
    `).join("")}
    <hr>
    <h3>Total: ${formatRupees(total)}</h3>
    <p>This is a demonstration bill only. No real payment has been made.</p>
  `;

  billResult.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

renderProducts();
renderCart();
