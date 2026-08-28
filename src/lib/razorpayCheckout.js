const CHECKOUT_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

let loadPromise = null;

function loadCheckoutScript() {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Razorpay Checkout can only be opened in the browser")
    );
  }
  if (window.Razorpay) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = CHECKOUT_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadPromise = null;
      reject(
        new Error(
          "Could not load the payment gateway — check your connection and try again"
        )
      );
    };
    document.body.appendChild(script);
  });
  return loadPromise;
}

/**
 * Opens Razorpay's hosted "Standard Checkout" modal — DeliverFlow's server
 * never touches card/UPI/bank details, this script is Razorpay's own
 * (loaded from their CDN) and the modal itself runs inside their iframe,
 * which is how PCI-DSS scope stays with the gateway instead of this app.
 *
 * Resolves with `{gatewayOrderId, gatewayPaymentId, signature}` once
 * Checkout reports success — the caller MUST still send these to the
 * backend's verify endpoint; nothing returned here is itself treated as
 * "payment succeeded" (see payment.service.js's verifyOnlinePayment for why
 * that would violate "don't trust the frontend"). Resolves with `null` if
 * the shopper dismisses the modal without paying, or if the gateway's own
 * client-side `payment.failed` event fires — both are non-error outcomes
 * the caller should treat as "not paid yet, can retry", not a thrown error.
 */
export async function openRazorpayCheckout({
  keyId,
  gatewayOrderId,
  amount,
  currency,
  orderNumber,
  customerName,
  customerEmail,
  customerPhone,
}) {
  await loadCheckoutScript();

  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let rzp;
    try {
      rzp = new window.Razorpay({
        key: keyId,
        order_id: gatewayOrderId,
        amount: Math.round(amount * 100),
        currency,
        name: "DeliverFlow",
        description: `Order ${orderNumber}`,
        prefill: {
          name: customerName || undefined,
          email: customerEmail || undefined,
          contact: customerPhone || undefined,
        },
        handler: (response) => {
          settle({
            gatewayOrderId: response.razorpay_order_id,
            gatewayPaymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
        },
        modal: {
          ondismiss: () => settle(null),
        },
      });
    } catch (error) {
      reject(error);
      return;
    }

    // The gateway's own client-side failure event — not authoritative
    // (the backend verify call / webhook is what actually decides), but
    // resolving here lets the UI stop spinning and offer a retry instead of
    // hanging until the shopper manually closes the modal.
    rzp.on("payment.failed", () => settle(null));

    rzp.open();
  });
}
