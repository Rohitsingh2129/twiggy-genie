# Architecture

**Twiggy** is a food delivery app for six Indian cities. **Genie** is the chat agent inside it. You can order by yourself or ask Genie. Both use one cart.

One idea explains most of the code: **the LLM proposes, plain code decides.**

```mermaid
flowchart LR
  B[Browser] -->|cookie| W["Next.js (web/)"]
  W -->|bearer token| R["REST routes"]
  subgraph F["FastAPI (backend/app)"]
    R --> S["Services: catalogue, cart, ordering"]
    R -->|chat| G["Genie (LangGraph)"]
    M["MCP server (/mcp)"] --> S
  end
  G -->|HTTP, same token| M
  G --> L[Gemini]
  O[Other AI apps] -->|bearer token| M
  S --> P[(Postgres)]
  G -->|chat memory| P
```

Genie never imports the cart, ordering or catalogue code. It uses the same MCP tools as any outside AI app. So it has no way around the rules.

## One order, from message to database

Say the user writes "paneer biryani for two".

1. The browser calls the Next.js route `/api/chat`. Next.js reads the token from the cookie and forwards the request to FastAPI ([forward.ts](web/lib/server/forward.ts)).
2. FastAPI finds the user from the token and starts a turn of at most 50 seconds ([turn.py](backend/app/genie/turn.py)). Events stream back while it runs.
3. Gemini asks for `search_restaurants`. The search leaves out closed restaurants, and dishes that break the user's diet or allergies. The app shows up to five options.
4. The user writes "the first one". Code works out which dish that is, and Gemini asks for `add_to_cart` and `preview_order`. Code checks both requests, including the number two.
5. `add_to_cart` changes `cart_items` and raises `carts.version`. `preview_order` checks every dish again and saves the bill in `confirmations` with a new id. The app shows it as a card.
6. The user presses **Place order**, which sends "Yes, place the order" with the id of the card. Code compares it with the stored preview and calls `place_order`. Gemini isn't asked.
7. [ordering.py](backend/app/ordering.py) locks the cart and the confirmation and checks everything once more. Then, in one transaction, it writes `orders` and `order_items`, marks the id as used and empties the cart.

Checkout does steps 5 to 7 over REST, with the same `ordering.py`.

## The LangGraph steps

[graph.py](backend/app/genie/graph.py) has three nodes:

| Node | Uses the LLM | Job |
|---|---|---|
| `check_reply` | No | Handles yes and no to a preview, "preview my order" and vague messages. Reads allergies, price limits and picks from the user's words |
| `think` | Yes | Gemini answers or asks for tools. Code then corrects false "order placed" claims and replies in the wrong language |
| `use_tools` | No | Checks and runs the tools, at most eight per message, then goes back to `think` or ends |

The conversation is saved per user and conversation id. Gemini reads the new message and the six turns before it.

## How it decides to ask or act

| The user | Genie |
|---|---|
| Says nothing concrete ("something nice") | Asks one fixed question, without Gemini |
| Names a taste or a budget | Shows options and adds nothing |
| Names a dish with one match, or picks an option | Adds it and shows a preview |
| Says "you choose" | Adds the top option and gives the reason |
| Asks a question | Answers, and changes nothing |
| Says "make it two" with several dishes in the cart | Asks which one, unless it was just talked about |

Gemini suggests the action. [rules.py](backend/app/genie/rules.py) and [consent.py](backend/app/genie/consent.py) allow it only if the user's own words ask for it. They understand English, Hinglish and Hindi. When they refuse, Gemini gets the reason and can ask the user.

## Why confirmation ids live in code

You can write "never order without a yes" in a prompt, but the right text can talk an LLM out of it. So:

- `place_order` is never offered to Gemini, and Gemini never sees a confirmation id.
- An id is a row in the database. It belongs to one user, works once and lasts five minutes. It is tied to one version of the cart, so any change to the cart, budget or profile ends it.
- Above ₹2,000 or over the budget, the first yes only creates a new id. The second yes needs that one.
- If Genie's last message asked something else, a bare "yes" orders nothing. Genie asks what it was for.

These rules are one small function in [confirmation.py](backend/app/confirmation.py).

## Safety layers

1. **Untrusted text stays out.** Eight restaurant descriptions contain planted instructions. No query selects descriptions, so no API or tool returns them.
2. **Tools.** Every tool takes the user from the token, never from an input.
3. **Services.** Diet, allergens, city and opening are checked when a dish is added, again in the preview, and again when ordering.
4. **Consent.** Genie's rules, described above.
5. **Confirmation ids.**
6. **Database.** It has constraints on diet, allergens and quantity, and allows only one order per confirmation id.
7. **Web.** The token never reaches browser JavaScript, and other sites can't change anything with the user's cookie.

`backend/attacks/` tries to break these layers. The [README](README.md#attack-results) has the results.

## Database

| Table | Holds |
|---|---|
| `restaurants`, `dishes` | The menu, loaded from `data/` |
| `users` | Login, address, city, diet, allergens, budget |
| `carts` | One per user, with its version. Its row is the lock for ordering |
| `cart_items` | Dishes and quantities, 1 to 50 |
| `confirmations` | Previews: bill, cart version, expiry, status |
| `orders`, `order_items` | Orders, with copies of names and prices |
| `genie_turns` | Tokens, tools, time and cost per message, never the text |
| `checkpoints` and others | LangGraph's conversation memory |

I don't store an order's status, except when it is cancelled. The code works it out from the time since the order, because no real kitchen reports back.

## Login

Passwords are hashed with Argon2. Signing in returns a JWT that is valid for seven days. The web server keeps it in an `httpOnly`, `Secure`, `SameSite=Lax` cookie. The same token works for REST and MCP. `/api/eval/token` creates test users without a password.

## Deployment

The web app and the backend are two separate Vercel deployments with one Postgres database. Their settings are in Vercel, not in this repo.

- Web: `BACKEND_URL`, and no `MOCK`.
- Backend: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `MCP_ALLOWED_HOSTS` with the public host, and `MCP_URL`, the address where Genie reaches `/mcp`. `GENIE_FALLBACK_MODEL` is optional. That model answers when the main one is over its limit or down.

The MCP server keeps no sessions. Any copy of the backend can answer any request.

## What I chose and rejected

| Chosen | Rejected | Reason |
|---|---|---|
| Genie uses MCP over HTTP | Calling the services directly | One set of rules for everyone. It costs one extra request per call |
| Rules in code | Rules only in the prompt | A fooled LLM ignores its prompt |
| Three nodes of my own | A ready-made agent loop | I need code before and after every LLM step |
| A small wrapper around the `mcp` client | `langchain-mcp-adapters` | It installs an older `mcp`, which breaks the server |
| Not reading descriptions | Cleaning them | A filter can miss something |
| Signed tokens | Sessions in the database | They are simple, and MCP clients can use them. The downside is that logout can't cancel a token |
| Postgres for chat memory | A second data store | One less thing to run |

## Known limits

- An outside AI app that holds a user's token can preview an order and then confirm it by itself. Twiggy can't see whether a person said yes. The token can also change the profile over REST.
- `/api/eval/token` is open to everyone. It only creates new test users.
- Logging out doesn't cancel a token, and there is no rate limiting.
- A fooled LLM can still write something untrue. The cards with the cart, bill and order don't come from it.
- Consent is read with word lists. An unusual phrase leads to one extra question.
- An allergy told only to Genie counts in that chat, not at checkout, until the user saves it.
- Delivery times start from the city centre, not from the address.
