
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

setGlobalOptions({ maxInstances: 10 });

initializeApp();

const db = getFirestore();

// Create a new SmartScan order
exports.createOrder = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please login first.");
  }

  const { storeId, items } = request.data || {};

  if (
    typeof storeId !== "string" ||
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 50
  ) {
    throw new HttpsError("invalid-argument", "Invalid order details.");
  }

  const orderRef = db.collection("stores")
    .doc(storeId)
    .collection("orders")
    .doc();

  const productRefs = items.map((item) => {
    if (
      !item ||
      typeof item.barcode !== "string" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new HttpsError("invalid-argument", "Invalid cart item.");
    }

    return db.collection("stores")
      .doc(storeId)
      .collection("products")
      .doc(item.barcode);
  });

  const order = await db.runTransaction(async (transaction) => {
    const snapshots = [];

    for (const ref of productRefs) {
      snapshots.push(await transaction.get(ref));
    }

    let total = 0;
    const orderItems = [];

    snapshots.forEach((snapshot, index) => {
      if (!snapshot.exists) {
        throw new HttpsError("not-found", "Product not found.");
      }

      const product = snapshot.data();
      const quantity = items[index].quantity;

      if (
        !Number.isFinite(product.price) ||
        product.price <= 0 ||
        !Number.isInteger(product.stock) ||
        product.stock < quantity
      ) {
        throw new HttpsError("failed-precondition", "Invalid price or insufficient stock.");
      }

      const itemTotal = product.price * quantity;
      total += itemTotal;

      orderItems.push({
        barcode: items[index].barcode,
        name: product.name,
        price: product.price,
        quantity,
        itemTotal
      });
    });

    if (!Number.isSafeInteger(Math.round(total * 100))) {
      throw new HttpsError("invalid-argument", "Order total is too large.");
    }

    transaction.create(orderRef, {
      userId: request.auth.uid,
      storeId,
      items: orderItems,
      total: Math.round(total * 100) / 100,
      currency: "INR",
      status: "pending",
      createdAt: FieldValue.serverTimestamp()
    });

    return {
      orderId: orderRef.id,
      total: Math.round(total * 100) / 100,
      currency: "INR",
      status: "pending"
    };
  });

  return order;
});
