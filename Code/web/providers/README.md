# Payment provider adapters

`server.mjs` loads one adapter from this folder, named by `COD_PAYMENT_PROVIDER`
(for example `COD_PAYMENT_PROVIDER=midtrans` loads `providers/midtrans.mjs`).
Only `test.mjs` exists today. The real adapter is written once the provider is chosen.

An adapter exports an object with:

- `label`: the provider's name, shown on the page under the Pay button.
- `createCheckout(order, { origin, markPaid })`: asks the provider for a checkout page for
  `order` (`orderId`, `sku`, `name`, `price {currency, amount}`) and returns `{ redirectUrl }`.
  Put `order.orderId` in the provider's own order or reference field. Return the buyer to
  `${origin}/?paid=<orderId>` after payment, so the page can show the order's state.
- `handleWebhook({ method, url, headers, body }, { markPaid, readOrders })`: receives the
  provider's notice at `/api/webhook`. It must check the notice really comes from the provider
  (its signature or a call back to the provider's API), and that the amount and currency match
  `readOrders()[orderId].price`. When the order is paid, it calls `await markPaid(orderId, ref)`.
  `markPaid` sends the signed order to the game once, however often the provider repeats itself.
  Return `{ status, body }`.
- `routes(req, res, url, helpers)` (optional): extra pages, such as the test checkout.

Refunds: the game server already revokes a refunded purchase (`refundPurchase` in
`economy.ts`, run by support, purchase key `web:<orderId>`). A provider's refund notice is
not wired to it yet; until it is, support enters web refunds the same way as store refunds.

Keys for the provider (server key, webhook secret) go in environment variables of the web
server, never in `public/`.
