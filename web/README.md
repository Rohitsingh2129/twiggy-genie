# Twiggy web app

The web app for Twiggy, a food delivery service in six Indian cities. You can browse and order by yourself, or ask Genie, its chat agent, which orders through Twiggy's MCP tools. Both fill the same cart, so you can start one way and finish the other. Nothing is ordered until you say yes to a preview.

Built with Next.js (App Router), TypeScript, Tailwind CSS and Motion.

## Run it

You need Node.js 20.11 or newer.

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The example settings turn on demo mode, so no backend is needed. Use **Use the demo account** on the login page, or sign up.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` then `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

## Environment variables

| Name | Meaning |
|---|---|
| `MOCK` | `1` serves demo data. Anything else uses the backend. |
| `BACKEND_URL` | Address of the Python backend, for example `http://127.0.0.1:8000` |

Both are read on the server for each request, so changing them needs a restart but not a new build. Without `MOCK=1` the app never falls back to demo data. If the backend is missing, it says so.

The session cookie is always `Secure`. Chrome, Edge and Firefox accept that on `http://localhost`. Safari doesn't, and neither does any browser on a phone opening `http://192.168.x.x`. Use HTTPS there, for example `npx next dev --experimental-https`.

## Demo mode

With `MOCK=1` the route handlers answer from `../data/*.json` and a "Demo data" badge is always visible. Click the badge while logged in to try each situation. It opens Genie and sends the message for you. When logged out, it points to the demo account.

| Situation | Message to send |
|---|---|
| Clarifying question | Something nice for dinner |
| Allergen refusal | I want peanut chikki (with a peanut allergy saved) |
| Order above ₹2,000 | Order 30 of your best dish for the office |
| Options, then another | Something spicy under 300, then "any alternative?" or "the second one" |
| Allergy to save | I'm allergic to peanuts |
| Expired preview | Show a quick preview (with something in the cart) |
| Closed restaurant | Order from, then the name of a closed restaurant |
| Dropped connection | Show me a network error, then retry |

Demo accounts, carts and orders live in memory. Restarting the server clears them. Demo orders arrive in about two minutes.

## How it fits together

```
browser  ->  app/api route handlers  ->  Python backend (or lib/server/mock)
             add the token from an
             httpOnly cookie
```

1. The browser calls only `/api/...` on the same origin, through `lib/api.ts`.
2. `app/api/[...path]/route.ts` checks the call against a list of allowed paths.
3. `lib/server/forward.ts` adds the token and forwards the call, or hands it to the demo server.
4. Chat replies stream back as events. `state/chat-reducer.ts` turns each event into a piece of the conversation, and `state/cart.tsx` updates the cart.

The full API is in [docs/API_CONTRACT.md](../docs/API_CONTRACT.md).

### One cart, two ways to order

- `state/cart.tsx` holds the one cart. Every Add button and every reply from Genie goes through it.
- Checkout calls `POST /api/checkout/preview` and `/place`. Genie makes its previews with its own tools. The server keeps only the newest one valid.
- `state/checkout.tsx` and `state/chat.tsx` tell each other about new previews, so the older one is shown as out of date.
- Both show `features/preview/PreviewSlip`, with the same checks, countdown and second question.
- Search and filters live in the address (`lib/search.ts`), so Back and shared links work.

## Pages

| Address | Page |
|---|---|
| `/` | Landing page: browse food or ask Genie |
| `/home` | First page after login |
| `/search` | Dishes and restaurants, with filters |
| `/restaurants/[id]` | Menu |
| `/checkout` | Preview, safety receipt and Place order |
| `/chat` | Genie as a full page. Everywhere else it opens as a panel |
| `/orders`, `/orders/[id]` | History and tracking |
| `/profile` | Address, diet, allergens, budget, colours and log out |
| `/credits` | Who took each food photo, with its licence |

## Folders

| Folder | Contents |
|---|---|
| `app/` | Pages and route handlers. Pages are thin and only place features. |
| `components/` | App shell, header, bottom bar, dish row, Add button, fields, theme switch, food photo, cuisine illustrations |
| `components/brand` | The Twiggy and Genie logos |
| `public/food` | Food photos and `credits.json` |
| `features/home` | Home page |
| `features/search` | Search results and filters |
| `features/menu` | Restaurant menu |
| `features/chat` | Genie: panel, message stream, tool steps, composer, voice |
| `features/ticket` | The cart, printed as a kitchen ticket |
| `features/checkout` | Checkout page |
| `features/preview` | Preview slip, safety receipt and confirmation, used by checkout and Genie |
| `features/account` | Landing, signup, login, profile |
| `features/orders` | Tracking, history, reorder, group orders, suggestions |
| `features/report` | Safety test results |
| `features/credits` | Photo credits |
| `state/` | React contexts: profile, cart, chat, checkout, Genie panel, search, theme, notices |
| `lib/` | Types, API client, stream reader, formatting, feature flags |
| `lib/server/` | Cookies, forwarding and the demo server. Never sent to the browser. |

## Colours and photos

- Every colour is a token in `app/globals.css`, written once as `light-dark(light, dark)`. Components never name a colour, so dark mode needs no code of its own.
- An element with `data-look="genie"` turns the same tokens violet for everything inside it. The panel, the phone sheet and `/chat` use it.
- Mango is for the one main action on a screen.
- The choice (Light, Dark or System) is in the cookie `twiggy_theme`. `app/layout.tsx` reads it on the server and sets `data-theme` on `<html>`, so the page never flashes. `state/theme.tsx` handles changes.
- `components/food/FoodPhoto.tsx` draws every photo in a fixed 4:3 frame. `lib/food.ts` finds the photo from the dish name without its size, or from the restaurant's cuisine and id. A dish without a photo gets the drawing of its cuisine.
- To add or replace a photo, save it as `public/food/<dish-name>.webp` (640 x 480, under 60 KB), set `hasPhoto` in `lib/food-photos.json` and add its author, licence and link to `public/food/credits.json`. Use only open licences.

## Options from Genie

- `features/chat/DishesPart.tsx` shows Genie's options as rows with a photo and the reason the server gives.
- Add and Swap call the cart API directly, through `state/cart.tsx`, without Genie. Swap adds the new dish first and removes the old one only if that worked. As soon as the cart has a dish, Genie shows two buttons: "Go to checkout" opens the same cart there, and "Order here" asks Genie for a preview in the chat, which still waits for a yes.
- `SaveAllergensPart.tsx` offers to save an allergy told only to Genie. Nothing is saved without that tap.
- `ToolSteps.tsx` folds two or more tool steps into one line, such as "Checked 3 things".
- Home hides cuisines that have no restaurant in the user's city.

## Feature flags

`lib/features.ts` lists the later features. Set one to `false` and it disappears completely. `liveTracking`, `usual`, `groupOrders`, `suggestions` and `attackReport` are off until the backend has their endpoints. Set them to `true` to try them in demo mode.

## Security notes

- The token stays in an httpOnly, Secure, SameSite=Lax cookie. Calls that change something are refused when they come from another site.
- Restaurant, dish, tool and model text is always rendered as text. Lint blocks `dangerouslySetInnerHTML`.
- Restaurant descriptions can hold prompt injections. The contract forbids sending them. As a safety net, Next.js removes the field from every JSON reply, and the stream reader removes it from chat events before anything uses them.
- Safety checks come from the server. The browser only displays them.
- A "yes" to Genie is sent with the id and step of the preview on the screen, and counts only if the server agrees. If a reply is cut off, the app checks the order list before it says what happened.
