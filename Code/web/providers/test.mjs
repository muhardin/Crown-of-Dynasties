// Test payments for a local server: the checkout page has one button that marks the order paid.
// server.mjs loads it only with COD_PAYMENT_PROVIDER=test and COD_WEB_TEST_PAYMENTS=true.

export default {
  label: 'Test payment (local only)',

  async createCheckout(order, { origin }) {
    return { redirectUrl: `${origin}/test-pay?order=${encodeURIComponent(order.orderId)}` };
  },

  async handleWebhook() {
    return { status: 404, body: { error: 'The test provider has no webhook.' } };
  },

  async routes(req, res, url, { markPaid, readOrders, send }) {
    if (url.pathname !== '/test-pay') return false;
    const id = String(url.searchParams.get('order') || '');
    const o = readOrders()[id];
    if (!o) { send(res, 404, '<p>Order not found.</p>'); return true; }
    if (req.method === 'POST') {
      await markPaid(id, 'test');
      res.writeHead(303, { Location: `/?paid=${encodeURIComponent(id)}` });
      res.end();
      return true;
    }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    send(res, 200, `<!doctype html><meta charset="utf-8"><title>Test payment</title><body style="font-family:sans-serif;padding:2rem">
<h1>Test payment</h1><p>${esc(o.name)} for Top-up ID ${esc(o.topupId)}. No money moves.</p>
<form method="post"><button>Pay (test)</button></form></body>`);
    return true;
  }
};
