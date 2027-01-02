# Telegram Mini App (GLIT)

The existing React storefront doubles as a Telegram Mini App. When opened inside
Telegram, it uses a compact mobile shell (header + bottom tabs) instead of the
desktop navbar, and authenticates via Telegram `initData` into the same Supabase
account system — so all existing API endpoints, cart, Bakong KHQR checkout,
orders, and reviews work unchanged.

## Setup

1. **Create a bot** with [@BotFather](https://t.me/BotFather) (`/newbot`) and copy
   the token into `server/.env`:

   ```env
   TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
   # Optional: max age of initData in seconds (default 86400)
   TELEGRAM_AUTH_MAX_AGE_SECONDS=86400
   ```

   Keep the token **server-side only**.

2. **Serve the client over HTTPS.** Telegram only loads Mini Apps from HTTPS.
   Current live tunnel: `https://rome-preventing-indication-cab.trycloudflare.com`
   → Vite dev server on `127.0.0.1:5173`. `client/vite.config.ts` allows
   `*.trycloudflare.com` hosts, and `client/.env` uses same-origin `VITE_API_URL=/api`
   so Vite proxies API calls to the Express server on port 5000 (no mixed content
   or `localhost` calls from Telegram's WebView).
   For production, build with `npm run build` and serve `client/dist` behind
   nginx/Caddy (proxying `/api` to Express).
   Add the public origin to `CLIENT_URL` in `server/.env` (comma-separated) and
   restart the server so CORS allows API calls from the Mini App.

3. **Attach the Mini App to the bot** (either or both):
   - BotFather → `/mybots` → your bot → **Bot Settings** → **Menu Button** →
     set URL to your HTTPS client URL.
   - Or set the default menu button via the Bot API:

     ```bash
     curl -X POST "https://api.telegram.org/bot<TOKEN>/setChatMenuButton" \
       -H "Content-Type: application/json" \
       -d '{"menu_button":{"type":"web_app","text":"Shop GLIT","web_app":{"url":"https://rome-preventing-indication-cab.trycloudflare.com"}}}'
     ```
   - Or send a message with a Web App button:

     ```bash
     curl -X POST "https://api.telegram.org/bot<TOKEN>/sendMessage" \
       -d "chat_id=<CHAT_ID>" \
       -d "text=Shop GLIT gear" \
       -d 'reply_markup={"inline_keyboard":[[{"text":"Open GLIT","web_app":{"url":"https://your-domain.example/"}}]]}'
     ```

4. **Restart the server** so `POST /api/auth/telegram` is active.

## Authentication flow

1. Telegram injects `https://telegram.org/js/telegram-web-app.js` and provides
   signed `initData` in `window.Telegram.WebApp.initData`.
2. `client/src/context/AuthContext.tsx` sends `initData` to
   `POST /api/auth/telegram`.
3. `server/src/services/telegramAuth.ts` verifies the `auth_date` freshness and
   validates `initData` using either the classic HMAC-SHA256 `hash` or the newer
   Ed25519 `signature` derived from `TELEGRAM_BOT_TOKEN`.
4. The server finds or creates a confirmed Supabase Auth user with email
   `<telegram_user_id>@glit.store` (legacy `tg<id>@telegram.local` accounts are
   migrated on next login), stores Telegram name/username/photo in
   `user_metadata`, and returns a one-time magic-link `token_hash`.
5. The client calls `supabase.auth.verifyOtp({ type: 'magiclink', token_hash })`
   to obtain a normal Supabase session, so `getAuthHeaders()` and every existing
   API endpoint work as in the web app.

Telegram login never elevates roles: only existing `admin`/`staff` roles are
preserved; all new Telegram users are `customer`.

## Web login with Telegram

The normal web `Login` page also shows an official Telegram Login Widget (via
`client/src/components/TelegramLoginButton.tsx`). It uses the same
`<telegram_user_id>@glit.store` Supabase account as the Mini App, so customers
can sign in from either surface. Customer registration and login are Telegram
only: first-time Telegram logins create the account automatically, and
`/register` redirects to the Telegram login page. Admin and staff accounts still
sign in with email and password on the `/admin` portal.

1. In [@BotFather](https://t.me/BotFather), open your bot → **Bot Settings** →
   **Domain** and add every web origin that will host the widget (for example
   `glit.store`, plus `localhost` for local testing if Telegram permits it).
   Use the HTTPS production domain for real sign-in.
2. The server must expose the bot username. `GET /api/auth/telegram/config`
   reads it from Bot API `getMe` (or the optional `TELEGRAM_BOT_USERNAME` env
   override). Ensure `TELEGRAM_BOT_TOKEN` is set and the API is reachable.
3. `POST /api/auth/telegram/web` validates the Login Widget payload using the
   widget HMAC algorithm (`secret = SHA256(bot_token)`, `auth_date` freshness)
   and returns the same one-time `token_hash` used by the Mini App flow.
4. If the widget does not appear on the login page, verify that
   `/api/auth/telegram/config` returns the bot username and that BotFather has the exact
   domain configured (including `www.` if applicable).

### Switching Telegram accounts

The legacy Telegram Login Widget keeps its own session in the browser, so after
signing out it can automatically reuse the previously authorized Telegram
account. To switch accounts, the login page offers **Use a different Telegram
account**:

1. `POST /api/auth/telegram/bot/start` creates a one-time token (10 minute TTL)
   and returns a `https://t.me/<bot>?start=login_<token>` deep link.
2. The user opens the link in Telegram with the account they want to use and
   presses **Start**. The bot receives `/start login_<token>` and creates the
   same `<telegram_user_id>@glit.store` Supabase account/session.
3. The login page polls `GET /api/auth/telegram/bot/status?token=...`; once
   confirmed it receives the one-time `token_hash`, signs in, and deletes the
   pending login.

By default the server long-polls Telegram `getUpdates` (single API instance).
If a webhook is configured for the bot instead, polling is skipped; point the
webhook at `POST /api/webhooks/telegram` and optionally set
`TELEGRAM_WEBHOOK_SECRET` to verify `X-Telegram-Bot-Api-Secret-Token`.

Admin/staff email sign-in remains available only by navigating directly to
`/admin`; it is intentionally not linked from the public login page.

## Order status notifications (bot DM)

When an order is placed (**Pending Payment**), then marked **PAID** (payment
approval), **SHIPPED**, or **DELIVERED** (admin fulfillment transition), the
server sends a Telegram DM using `TELEGRAM_BOT_TOKEN` to the customer's Telegram
account linked at sign-in.

- Customers must have started/opened the storefront bot once so Telegram allows
  the bot to message their chat ID.
- Customer notification action buttons open the Telegram Mini App. When the bot
  username is known (from `TELEGRAM_BOT_USERNAME` or Bot API `getMe`), customer
  buttons use `startapp=order_<tranId>`; `TelegramShell` routes to
  `/account?order=<tranId>`. The bot-login confirmation uses
  `startapp=path_<base64url>` for the saved return route. If the bot username
  cannot be resolved, buttons are omitted instead of falling back to website
  links.
- The admin payment-proof alert is the exception: its **Review Order in Admin**
  button links directly to the website order detail page
  (`<CLIENT_URL>/admin/orders/<orderIdOrTranId>`) so admins can verify the order
  in the desktop admin portal.
- Notifications are fire-and-forget: failures are logged and never block payment
  approval or order updates.
- Web-only customers without a linked Telegram ID are skipped.

## Mini App order history & reorder

`/account` shows order history from `GET /api/orders/mine`. Each order card can:

- **Copy delivery details** (order number, recipient, phone, address, map link)
  to the clipboard with a fallback for older WebViews.
- **Reorder** in one tap: current prices, stock, images, and availability are
  resolved live from the catalog, available variants are added to the cart, and
  the app navigates to `/cart` to complete checkout.

## Files

- `server/src/services/telegramAuth.ts` — `initData` + Login Widget verification + Supabase user mapping
- `server/src/services/telegramLogin.ts` — bot deep-link account-switch login, one-time token store, update polling
- `server/src/services/telegramNotifications.ts` — Telegram order status DMs and Mini App order deep links
- `server/src/controllers/orderController.ts` — customer order history with live reorder metadata
- `server/src/controllers/authController.ts` — `telegramAuthenticate`, `telegramAuthConfig`, `telegramWebAuthenticate`, bot-login start/status, webhook
- `server/src/routes/authRoutes.ts` — `GET /api/auth/telegram/config`, `POST /api/auth/telegram`, `POST /api/auth/telegram/web`, bot-login routes
- `server/src/routes/webhookRoutes.ts` — Bakong webhook + optional `POST /api/webhooks/telegram`
- `client/src/components/TelegramLoginButton.tsx` — Telegram Login Widget for web auth pages
- `client/src/lib/telegram.ts` — WebApp SDK helper (ready/expand/haptics/BackButton)
- `client/src/components/telegram/TelegramShell.tsx` — compact Mini App shell + bottom tabs
- `client/src/context/AuthContext.tsx` — automatic Telegram sign-in when `initData` is present + web Telegram sign-in
- `client/src/App.tsx` — switches between desktop shell and Telegram shell
- `client/index.html` — loads Telegram WebApp SDK
