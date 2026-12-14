# Wappify

Wappify helps shops sell on WhatsApp. An assistant answers customers, builds the order, sends a bill and takes the payment. When a chat needs a person, the team steps in from a shared inbox and hands it back when they're done.

## Try it

You need Node.js 20.12 or newer. Nothing else: no accounts, no keys, no database.

```bash
npm install
npm run demo
```

Open <http://localhost:3000>, choose **Log in**, and pick who you want to be:

| Person | What you see |
|---|---|
| Kavya | Owns Gulmohar, a block-print store with months of chats, orders and campaigns |
| Rohan | Helps run it: everything except managing admins |
| Meera | Answers chats and ships orders. Can look at products, campaigns and rules, but not change them |
| Arjun | Brand new, and goes through setting up a store |
| Platform Admin | Runs Wappify itself, and approves stores' plan payments |

Messages never leave your computer. The demo's assistant is a simple stand-in; put an `OPENROUTER_API_KEY` in `wappify-backend/.env` to talk to the real one. `npm run demo -- --fresh` starts over.

The demo skips Clerk and asks who you want to be. To use your own Clerk login with the same local database, put your Clerk development keys (`pk_test_…` and `sk_test_…`) in `wappify-dashboard/.env` and run `npm run demo -- --clerk`. You'll set up your own store, and WhatsApp stays simulated.

## What's inside

```text
packages/db          Database schema, migrations and demo data
packages/core        Rules both apps share: plans, order states, opening hours, audiences, encryption
wappify-backend      Receives WhatsApp messages, runs the assistant, sends replies and campaigns
wappify-dashboard    Landing page, the store's dashboard, the customer's payment page
```

[How it fits together](docs/architecture.md) explains the design. [Going live](PRODUCTION_SETUP.md) covers deployment, and [WhatsApp setup](docs/twilio-whatsapp-setup.md) covers Twilio.

## Develop against real services

```bash
cp wappify-backend/.env.example wappify-backend/.env
cp wappify-dashboard/.env.example wappify-dashboard/.env
# Fill both in, then:
npm run db:deploy
npm run dev
```

If your database already has Wappify's tables from before December 2026, follow [Upgrading an existing database](PRODUCTION_SETUP.md#upgrading-an-existing-database) before `db:deploy`.

| Command | Does |
|---|---|
| `npm test` | Runs all tests. The backend's run against a real Postgres it starts itself |
| `npm run typecheck`, `npm run lint` | Checks types and style |
| `npm run build` | Builds both apps for production |
| `npm run migrate -w @wappify/db -- --name <what_changed>` | Creates a migration after you edit the schema |

## License

MIT © 2026 Gauhar Alam
