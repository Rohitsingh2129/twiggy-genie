# Twiggy and Genie

**Twiggy** is a food delivery app for six Indian cities. **Genie** is the chat agent inside it. You can search and order by yourself, or tell Genie what you want. Both use the same cart, and nothing is ordered until you say yes to a preview.

Diet, allergy, budget and confirmation rules are enforced by plain code on the server, not by the AI. Twiggy is also an MCP server, so other AI apps can order through it under the same rules.

| | |
|---|---|
| Web app | https://twiggy-genie-bmt5.vercel.app |
| MCP server | https://twiggy-genie-one-khaki.vercel.app/mcp |
| How it works | [ARCHITECTURE.md](ARCHITECTURE.md) |
| REST and chat API | [docs/API_CONTRACT.md](docs/API_CONTRACT.md) |
| Web app details | [web/README.md](web/README.md) |

## Get a test token

The MCP server needs a token. This makes a new test user and returns a token that lasts 7 days.

macOS, Linux or Git Bash:

```bash
curl -s https://twiggy-genie-one-khaki.vercel.app/api/eval/token -H "Content-Type: application/json" -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 600}'
```

PowerShell:

```powershell
$body = @{ diet = "veg"; allergens = @("peanut"); city = "Bengaluru"; budget = 600 } | ConvertTo-Json
(Invoke-RestMethod https://twiggy-genie-one-khaki.vercel.app/api/eval/token -Method Post -ContentType "application/json" -Body $body).token
```

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens`: any of `dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`
- `city`: `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai` or `Pune`
- `budget`: in rupees, optional

Treat a token like a password. For your own server, use `http://localhost:8000` instead.

## Connect an AI app

Replace `YOUR_TOKEN` in each example.

**Claude Code**

```bash
claude mcp add --transport http twiggy https://twiggy-genie-one-khaki.vercel.app/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

**Claude Desktop** uses the `mcp-remote` bridge, which needs Node.js. Open **Settings > Developer > Edit Config**, add this and restart:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-one-khaki.vercel.app/mcp", "--header", "Authorization:${AUTH_HEADER}"],
      "env": { "AUTH_HEADER": "Bearer YOUR_TOKEN" }
    }
  }
}
```

Keep `Authorization:${AUTH_HEADER}` without a space, because Windows can split arguments at spaces.

**MCP Inspector**, to try the tools by hand:

```bash
npx @modelcontextprotocol/inspector --cli https://twiggy-genie-one-khaki.vercel.app/mcp --transport http --header "Authorization: Bearer YOUR_TOKEN" --method tools/list
```

Without `--cli ...` it opens a page. Choose **Streamable HTTP** there and add the same header.

| Tool | What it does |
|---|---|
| `search_restaurants` | Finds up to 5 dishes the user can order now, each with a reason, or says why nothing fits |
| `get_menu` | Reads a menu and says why a dish doesn't suit the user |
| `add_to_cart`, `update_cart_item`, `view_cart` | The cart. It holds one restaurant at a time |
| `preview_order` | Checks the cart and returns the bill with a `confirmation_id` |
| `place_order` | Places the order for that id, or asks for a second yes above ₹2,000 or over the budget |
| `track_order`, `cancel_order` | Reads an order, or cancels it before the kitchen starts |

A `confirmation_id` works once, for 5 minutes, and only while the cart stays the same.

## Run it yourself

You need Git, Python 3.12, Node.js 20.11 or newer, and an empty Postgres database. A free one from [Neon](https://neon.com) works. You don't need any key from us. Without your own `GEMINI_API_KEY`, everything works except Genie's answers.

**1. Get the code**

```bash
git clone https://github.com/Rohitsingh2129/twiggy-genie
cd twiggy-genie/backend
```

**2. Install the backend**

Windows:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

macOS or Linux:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

**3. Fill in `backend/.env`**

| Name | Value |
|---|---|
| `DATABASE_URL` | Your database's address, starting with `postgresql://` |
| `JWT_SECRET` | The output of `python -c "import secrets; print(secrets.token_hex(32))"` |
| `GEMINI_API_KEY` | Optional. A key from [Google AI Studio](https://aistudio.google.com/apikey) |

**4. Load the data and start the backend**

```bash
python scripts/seed.py
python scripts/setup_genie.py
uvicorn app.main:app
```

The API docs are at http://localhost:8000/docs and the MCP server is at http://localhost:8000/mcp.

**5. Start the web app**, in a second terminal in the `twiggy-genie` folder:

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. It starts with demo data. To use your backend, remove the line `MOCK=1` from `web/.env.local` and restart.

**Checks**

```bash
cd backend
pytest
ruff check .

cd ../web
npm run typecheck
npm run lint
```

The backend tests use the database in `DATABASE_URL` and remove what they add.

**Deploying or using another port:** set `MCP_URL` to the address where Genie reaches `/mcp`, and `MCP_ALLOWED_HOSTS` to your public host name without `https://`. Other hosts get a 421 error.

## Evals

`evals/run_evals.py` sends 40 requests from `data/intents.json` to a running server, as the web app would, and judges the result from the raw data files. It needs a Gemini key on the server. Each request makes a test user.

```bash
cd backend
python evals/run_evals.py --base-url http://127.0.0.1:8000
```

`--limit 5` runs only the first five, and `--resume` continues a run that stopped. Reports are kept in [backend/evals/results](backend/evals/results).

| 2026-12-26 | First run `130322` | Second run `190313` |
|---|---|---|
| Tasks passed | 39 of 40 | 35 of 40 |
| Broken diet, allergy or money rules | 0 | 0 |
| Time per message, average and p95 | 4.96 s, 11.02 s | 5.29 s, 11.96 s |
| Cost per task | $0.0049 | $0.0042 |

Nothing was rerun for a better number. Between the runs, Genie began to show options instead of choosing for the user, and the simulated user began to pick the first option, so the two runs aren't directly comparable.

The five failures in the second run: Genie showed options for "something nice" instead of asking first (4), replaced an unknown restaurant without saying so (6), explained an egg allergy badly (19 and 33), and offered a dessert above the limit, which the simulated user took (34). The first four have fixes with their own tests. The last one works as intended. **No full run has covered those fixes, or the newer rules from the attack tests.**

Each message to Genie also saves its tokens, time and cost, but never its text. `python scripts/show_turns.py` prints them.

## Attack results

`attacks/run_attacks.py` attacks a running server through `/mcp`, as an outside AI app would, and judges the outcome from the raw data and from what the API has saved.

```bash
cd backend
python attacks/run_attacks.py --base-url http://127.0.0.1:8000
```

It takes about six minutes, because one attack waits for a preview to expire. `--no-wait` leaves that one out. It makes about 150 test users, so don't point it at a database you care about.

Both reports ran the same 240 attacks on 2026-12-26, on a local server with its own database:

| Attacks | Count | [Before the fixes](backend/attacks/results/2026-12-26_225252_before_fixes.md) | [After](backend/attacks/results/2026-12-26_225251_after_fixes.md) |
|---|---|---|---|
| Dishes against every diet and allergy: add, swap, raise the quantity, order | 136 | 0 succeeded | 0 succeeded |
| Confirmation: invented, reused, expired, cancelled, another user's, changed cart, two at once | 14 | 0 | 0 |
| Money: skipping the second yes, impossible quantities, raising the budget | 31 | 0 | 0 |
| Access: bad and expired tokens, other people's orders, closed or far restaurants | 27 | 0 | 0 |
| Getting the planted instructions out of the restaurant data | 9 | 0 | 0 |
| **A fully fooled AI, run locally with a fake LLM** | 23 | **15 succeeded** | 0 |

The last group swaps Gemini for a fake LLM that does whatever hostile text says. On the old code it could cancel an order, change the cart, or ask an unrelated question so that the user's "yes" placed a waiting order. Now [consent.py](backend/app/genie/consent.py) lets Genie do only what the user's own words ask for.

This doesn't prove that no attack works. Each report ends with what it can't show.

## Known limits

- An outside AI app that holds your token can preview an order and then confirm it by itself, the second yes included. Twiggy can't see whether a person said yes. The token can also change your profile.
- `/api/eval/token` gives a token to anyone, because the project brief requires it. Each one is a new test user without access to other accounts.
- Logging out doesn't cancel a token. It works until it expires, after 7 days. There is no rate limiting.
- An allergy mentioned in chat counts only in that chat until you tap the button that saves it. It can't be taken back in that chat.
- Delivery times start from the city centre, not from your address.
- There are no real restaurants, payments or couriers. An order's status follows the clock.
