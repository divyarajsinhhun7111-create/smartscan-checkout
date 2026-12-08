
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

setGlobalOptions({ maxInstances: 10 });
initializeApp();

const db = getFirestore();
const STORE_ID = "demo-store";
const GST_RATE = 0.18;

// CREATE PENDING ORDER
exports.createOrder = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please login first.");
  }

  const { storeId, items } = request.data || {};

  if (storeId !== STORE_ID || !Array.isArray(items) ||
      items.length === 0 || items.length > 50) {
    throw new HttpsError("invalid-argument", "Invalid order details.");
  }

  // Combine duplicate barcode items
  const quantities = new Map();

  for (const item of items) {
    if (!item || typeof item.barcode !== "string" ||
        !Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new HttpsError("invalid-argument", "Invalid cart item.");
    }

    quantities.set(
      item.barcode,
      (quantities.get(item.barcode) || 0) + item.quantity
    );
  }

  const orderRef = db.collection("stores")
    .doc(STORE_ID).collection("orders").doc();

  const productEntries = [...quantities.entries()];
  const productRefs = productEntries.map(([barcode]) =>
    db.collection("stores").doc(STORE_ID)
      .collection("products").doc(barcode)
  );

  return await db.runTransaction(async (transaction) => {
    const snapshots = [];

    for (const ref of productRefs) {
      snapshots.push(await transaction.get(ref));
    }

    let subtotal = 0;
    const orderItems = [];

    snapshots.forEach((snapshot, index) => {
      if (!snapshot.exists) {
        throw new HttpsError("not-found", "Product not found.");
      }

      const [barcode, quantity] = productEntries[index];
      const product = snapshot.data();

      if (!Number.isFinite(product.price) || product.price <= 0 ||
          !Number.isInteger(product.stock) || product.stock < quantity) {
        throw new HttpsError(
          "failed-precondition",
          "Invalid price or insufficient stock."
        );
      }

      const itemTotal = Math.round(product.price * quantity * 100) / 100;
      subtotal += itemTotal;

      orderItems.push({
        barcode,
        name: product.name || "Product",
        price: product.price,
        quantity,
        itemTotal
      });
    });

    subtotal = Math.round(subtotal * 100) / 100;
    const tax = Math.round(subtotal * GST_RATE * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    transaction.create(orderRef, {
      userId: request.auth.uid,
      storeId: STORE_ID,
      items: orderItems,
      subtotal,
      tax,
      taxRate: GST_RATE,
      total,
      currency: "INR",
      status: "pending",
      paymentStatus: "unpaid",
      paymentMode: "demo",
      createdAt: FieldValue.serverTimestamp()
    });

    return {
      orderId: orderRef.id,
      subtotal,
      tax,
      total,
      currency: "INR",
      status: "pending"
    };
  });
});


// COMPLETE DEMO PAYMENT AND DEDUCT STOCK ONCE
exports.completeDemoPayment = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please login first.");
  }

  const orderId = request.data?.orderId;

  if (typeof orderId !== "string" || !orderId.trim()) {
    throw new HttpsError("invalid-argument", "Invalid order ID.");
  }

  const orderRef = db.collection("stores")
    .doc(STORE_ID).collection("orders").doc(orderId);

  return await db.runTransaction(async (transaction) => {
    const orderSnap = await transaction.get(orderRef);

    if (!orderSnap.exists) {
      throw new HttpsError("not-found", "Order not found.");
    }

    const order = orderSnap.data();

    if (order.userId !== request.auth.uid) {
      throw new HttpsError("permission-denied", "This order is not yours.");
    }

    // Prevent a second stock deduction
    if (order.paymentStatus === "paid_demo" &&
        order.status === "paid_demo") {
      return {
        success: true,
        alreadyPaid: true,
        orderId,
        total: order.total
      };
    }

    if (order.status !== "pending" ||
        !Array.isArray(order.items) || order.items.length === 0) {
      throw new HttpsError("failed-precondition", "Order cannot be paid.");
    }

    const productRefs = order.items.map(item =>
      db.collection("stores").doc(STORE_ID)
        .collection("products").doc(item.barcode)
    );

    // Read every product before writing anything
    const productSnaps = [];

    for (const ref of productRefs) {
      productSnaps.push(await transaction.get(ref));
    }

    productSnaps.forEach((snap, index) => {
      const item = order.items[index];

      if (!snap.exists) {
        throw new HttpsError("not-found", "A product no longer exists.");
      }

      const product = snap.data();

      if (!Number.isInteger(product.stock) ||
          product.stock < item.quantity) {
        throw new HttpsError(
          "failed-precondition",
          "Insufficient stock. Payment was not completed."
        );
      }
    });

    // Stock updates happen only after all checks pass
    productSnaps.forEach((snap, index) => {
      const item = order.items[index];
      transaction.update(productRefs[index], {
        stock: snap.data().stock - item.quantity
      });
    });

    transaction.update(orderRef, {
      status: "paid_demo",
      paymentStatus: "paid_demo",
      paymentMode: "demo",
      paidAt: FieldValue.serverTimestamp()
    });

    return {
      success: true,
      alreadyPaid: false,
      orderId,
      total: order.total
    };
  });
});


// EMPLOYEE BILL VERIFICATION
exports.verifyBill = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Employee login required.");
  }

  const userRef = db.collection("users").doc(request.auth.uid);
  const userSnap = await userRef.get();

  if (!userSnap.exists ||
      userSnap.data().role !== "employee" ||
      userSnap.data().storeId !== STORE_ID) {
    throw new HttpsError("permission-denied", "Employee access required.");
  }

  const orderId = request.data?.orderId;

  if (typeof orderId !== "string" || !orderId.trim()) {
    throw new HttpsError("invalid-argument", "Invalid bill code.");
  }

  const orderSnap = await db.collection("stores")
    .doc(STORE_ID).collection("orders").doc(orderId).get();

  if (!orderSnap.exists) {
    throw new HttpsError("not-found", "Bill not found.");
  }

  const order = orderSnap.data();

  return {
    orderId,
    status: order.status || "pending",
    paymentStatus: order.paymentStatus || "unpaid",
    total: order.total || 0,
    items: order.items || [],
    paid: order.paymentStatus === "paid_demo" &&
          order.status === "paid_demo"
  };
});
