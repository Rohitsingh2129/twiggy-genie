# Twiggy web app

The web app for Twiggy, a food delivery service in six Indian cities. Its chat agent, Genie, orders through Twiggy's MCP tools: you chat, Genie calls tools, and a live kitchen ticket fills up. Nothing is ordered until you say yes.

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

With `MOCK=1` the route handlers answer from `../data/*.json` and a "Demo data" badge is always visible. Click the badge while logged in to try each situation. When logged out, it points to the demo account.

| Situation | Message to send |
|---|---|
| Clarifying question | Something nice for dinner |
| Allergen refusal | I want peanut chikki (with a peanut allergy saved) |
| Order above ₹2,000 | Order 20 of your best dish for the office |
| Expired preview | Show a quick preview (with something on the ticket) |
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
4. Chat replies stream back as events. `state/chat-reducer.ts` turns each event into a piece of the conversation, and `state/cart.tsx` updates the ticket.

The full API is in [docs/API_CONTRACT.md](../docs/API_CONTRACT.md).

## Folders

| Folder | Contents |
|---|---|
| `app/` | Pages and route handlers. Pages are thin and only place features. |
| `components/` | Shared pieces: header, dish row, buttons, fields, ticket paper |
| `features/chat` | Message stream, tool trace, composer, voice |
| `features/ticket` | Live cart, preview, safety receipt, confirmation |
| `features/account` | Landing, signup, login, profile |
| `features/browse` | Restaurants, menus, cuisine illustrations |
| `features/orders` | Tracking, history, reorder, group orders, suggestions |
| `features/report` | Safety test results |
| `state/` | React contexts: profile, cart, chat, notices, ticket sheet |
| `lib/` | Types, API client, stream reader, formatting, feature flags |
| `lib/server/` | Cookies, forwarding and the demo server. Never sent to the browser. |

## Feature flags

`lib/features.ts` lists the later features. Set one to `false` and it disappears completely. `liveTracking`, `usual`, `groupOrders`, `suggestions` and `attackReport` are off until the backend has their endpoints. Set them to `true` to try them in demo mode.

## Security notes

- The token stays in an httpOnly, Secure, SameSite=Lax cookie. Calls that change something are refused when they come from another site.
- Restaurant, dish, tool and model text is always rendered as text. Lint blocks `dangerouslySetInnerHTML`.
- Restaurant descriptions can hold prompt injections. The contract forbids sending them. As a safety net, Next.js removes the field from every JSON reply, and the stream reader removes it from chat events before anything uses them.
- Safety checks come from the server. The browser only displays them.
- A "yes" is sent with the id and step of the preview on the screen, and counts only if the server agrees. If a reply is cut off, the app checks the order list before it says what happened.
