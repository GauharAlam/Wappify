# How it fits together

```mermaid
flowchart LR
  customer([Customer on WhatsApp]) <--> twilio[Twilio]
  twilio -- signed webhook --> api
  subgraph backend [wappify-backend]
    api[Web server] --> queue[(Queue)]
    queue --> inbound[Inbound worker]
    inbound --> router[Router]
    router --> assistant[Assistant, OpenRouter]
    router --> send[sendMessage]
    campaigns[Campaign worker] --> send
  end
  send --> twilio
  razorpay[Razorpay] -- signed webhook --> api
  team([Store's team]) <--> dashboard[wappify-dashboard]
  dashboard -- shared token --> api
  backend <--> db[(Postgres)]
  dashboard <--> db
```

Postgres is the only thing both apps depend on. It holds the data, the message queue and uploaded photos, so there's one thing to back up and nothing to keep in step.

## What lives where

| Package | Owns | Rule |
|---|---|---|
| `packages/db` | Schema, migrations, demo data | The only Prisma schema |
| `packages/core` | Decisions both apps make: plans and limits, order states, opening hours, rule matching, audiences, encryption | No web or framework code. `@wappify/core` is safe in a browser; `@wappify/core/server` isn't |
| `wappify-backend` | Anything that talks to WhatsApp or the AI model | The only place that sends a WhatsApp message |
| `wappify-dashboard` | Every screen, and the API behind them | Asks the backend to send, never sends itself |

## A message, start to finish

1. Twilio posts it. The backend checks the signature, saves it as a `WebhookEvent` and answers immediately. A repeated delivery is ignored.
2. The inbound worker picks it up straight away. One customer's messages are handled in order, one at a time; different customers are handled at once. Several backends can share the work.
3. All stores share one number, so the worker finds the store: a `STORE-<code>` in the message, or the store this person last spoke to (`ChannelRoute`).
4. The router decides who answers, first match wins:
   1. STOP or START changes whether they get campaigns.
   2. If a person has the chat, the assistant stays quiet.
   3. The first message from a store link gets a welcome.
   4. "buy" and a product name goes straight to a bill, unless one of the store's own rules answers first.
   5. The store's rules, from the top.
   6. A photo or file goes to a person, because the assistant can't see it.
   7. Outside opening hours, the store's closed message.
   8. The assistant.
5. The assistant looks up products, prices, stock and orders with tools, so they come from the database and not from the model. If it fails, a person gets the chat and the customer is told so.
6. `sendMessage` saves the reply before sending it. If sending fails, the team sees it in the inbox.

If processing crashes, it's retried after 5 seconds, then 30, then 2 minutes, then 10. A retry never sends a second reply.

## Two words about chats

- `isEscalated` means a person has the chat. Only a person hands it back.
- `awaitingReply` means the customer wrote last and nobody has answered.

"Waiting" in the inbox is both. That's the number the team works down to zero.

## Payments

An order starts as `PENDING`, and `settleOrder` in `packages/core` is the only way it becomes `PAID`. It does that once, however many times a webhook repeats or someone clicks, and takes the stock at the same moment. Cancelling a paid order puts the stock back.

- **Razorpay** confirms by webhook, signed with the store's own secret. The amount has to cover the bill.
- **UPI** can't confirm itself. The customer enters the reference number on their bill, the order shows under **Check payment**, and an owner or admin confirms it once the money is in the bank.
- If Razorpay can't make a link and the store has a UPI ID, the bill is paid by UPI instead.

Money goes straight to the store. Wappify never holds it.

## Keeping stores apart

- Every query is limited to the signed-in person's store. Another store's order is "not found", not "not allowed".
- Pages call `requireStore()` or `requireManager()` themselves. Routes are wrapped in `api()`, which checks the session, the role and the input. `wappify-dashboard/test/guards.test.ts` fails if a new one forgets.
- Owners can do everything. Admins can do everything except manage other admins. Agents answer chats, ship orders and edit customers. They can see the rest but not change it, and can't confirm payments.
- Middleware only makes the session readable. It doesn't decide access, and it's skipped on the landing page and bills so those don't depend on Clerk.
- Stores' Razorpay secrets are encrypted in the database and never sent to the browser.

## How the dashboard stays current

Each page is rendered on the server with its data, then kept fresh in the browser. One small request, `/api/pulse`, runs every 3 seconds and says whether chats or orders changed; only then is the affected list fetched again. There are no sockets to keep alive.

## How it looks

The idea is a printed bill: chats become bills, so a torn paper bill is the one object that repeats, from the logo to the landing page to the customer's receipt.

Colour always means the same thing, and never appears without a word or an icon beside it:

| Colour | Means |
|---|---|
| Green (`leaf`) | The assistant, and the main action on a screen |
| Pink (`rani`) | A person |
| Gold (`gold`) | Money |

Each has a mark for icons and charts, an ink for text and a tint for backgrounds, with separate values for dark mode, all in `wappify-dashboard/app/globals.css`. The three marks were checked to stay distinguishable with colour blindness in both themes, and the text colours pass 4.5:1 contrast. Gold is only 2.6:1 against white as a mark, which is why every chart has labels and a table view. Check both again before changing a value.

Anek Latin is for headings, Figtree for everything else, and Spline Sans Mono only for bills and payment references. Marketing pages, sign-in and bills are always light.

## Decisions worth knowing

- **Postgres instead of Redis.** Redis held the queue's wake-ups and which store a customer belonged to. Losing it lost customers. Postgres already had to be there.
- **One shared WhatsApp number.** Stores can start in minutes without Meta approving each one. The cost is that store links matter, and a problem with the number affects every store.
- **Campaigns don't retry messages that were interrupted.** Writing to someone twice is worse than missing one, so they're marked as failed.
- **Photos are in Postgres.** One less service to run, at the price of bigger backups.
- **The demo can't be switched on in production.** It's compiled out of production builds.
