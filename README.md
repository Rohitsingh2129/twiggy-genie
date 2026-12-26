# Twiggy and Genie

**Twiggy** is a food delivery service for six Indian cities: accounts, restaurants, a cart, orders, a REST API and an MCP server.

**Genie** is the chat agent inside Twiggy. It orders food only through Twiggy's MCP tools, and only after the user says yes to a preview.

Diet, allergen, budget and confirmation rules are enforced by the server, not by the AI.

| Folder | Contents |
|---|---|
| `backend/` | FastAPI app, MCP server, database models, tests |
| `web/` | Next.js web app ([README](web/README.md)) |
| `docs/` | [API contract](docs/API_CONTRACT.md) |
| `data/` | Sample restaurants and dishes |

The chat endpoint that connects Genie to the web app isn't built yet. Chat works in the web app's demo mode, and the MCP tools work with any MCP client.

## Run it

You need Python 3.12, Node.js 20.11 or newer, and a Postgres database such as Neon.

Create `backend/.env`:

| Name | Meaning |
|---|---|
| `DATABASE_URL` | Postgres address, starting with `postgresql://` |
| `JWT_SECRET` | A long random string that signs login tokens |
| `MCP_ALLOWED_HOSTS` | Optional. Hosts that may serve `/mcp`, separated by commas. The default is `localhost,127.0.0.1,[::1]` |

When you deploy, set `MCP_ALLOWED_HOSTS` to the public host name without `https://`, such as `twiggy.example.com`. Any other host gets a 421 error.

Start the backend, on Windows:

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python scripts/seed.py
uvicorn app.main:app --reload
```

On macOS or Linux, use `python3.12 -m venv .venv` and `source .venv/bin/activate`.

The API is at http://localhost:8000, its docs at http://localhost:8000/docs, and the MCP server at http://localhost:8000/mcp.

Start the web app in a second terminal:

```bash
cd web
npm install
npm run dev
```

First copy `web/.env.example` to `web/.env.local`. It starts in demo mode. Remove `MOCK=1` to use the backend.

Run the checks from `backend/`. The tests use the database in `DATABASE_URL` and remove what they add.

```bash
pytest
ruff check .
ruff format --check .
```

## Get a test token

This makes a test user with the diet, allergens, city and budget you choose. The token lasts 7 days.

PowerShell:

```powershell
$body = @{ diet = "veg"; allergens = @("peanut"); city = "Bengaluru"; budget = 600 } | ConvertTo-Json
(Invoke-RestMethod http://localhost:8000/api/eval/token -Method Post -ContentType "application/json" -Body $body).token
```

macOS or Linux:

```bash
curl -s http://localhost:8000/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 600}'
```

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens`: any of `dairy`, `gluten`, `soy`, `peanut`, `tree_nut`, `egg`, `shellfish`
- `city`: `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai` or `Pune`
- `budget`: optional, in rupees

The endpoint needs no login, so don't leave it open on a public server. Treat a token like a password.

## Connect MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

In the page that opens, choose **Streamable HTTP**, enter `http://localhost:8000/mcp`, and add the header `Authorization` with the value `Bearer YOUR_TOKEN`. Connect, then list the tools.

Or without a browser:

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:8000/mcp --transport http --header "Authorization: Bearer YOUR_TOKEN" --method tools/list
```

## Connect Claude Desktop

Claude Desktop reaches the server through the `mcp-remote` bridge, which needs Node.js. Open **Settings > Developer > Edit Config**, add this, and restart Claude Desktop:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8000/mcp", "--header", "Authorization:${AUTH_HEADER}"],
      "env": { "AUTH_HEADER": "Bearer YOUR_TOKEN" }
    }
  }
}
```

Keep `Authorization:${AUTH_HEADER}` without a space, because Windows can split arguments at spaces.

## MCP tools

The user always comes from the token. No tool takes a user id.

| Tool | Inputs | What it does |
|---|---|---|
| `search_restaurants` | `query`, `cuisine`, `veg_only`, `max_price`, `min_spice`, `max_spice`, `min_rating`, `max_eta`, `exclude_allergens` | Finds up to 10 dishes the user can order now, with their restaurants |
| `get_menu` | `restaurant_id` | Reads a whole menu and says why a dish doesn't suit the user |
| `add_to_cart` | `dish_id`, `quantity=1`, `start_new_cart=false` | Adds a dish. One cart holds one restaurant |
| `update_cart_item` | `dish_id`, `quantity` | Sets the quantity. 0 removes the dish |
| `view_cart` | | Reads the cart |
| `preview_order` | `budget` | Checks the cart and returns the bill with a `confirmation_id`. `budget` can only lower the current one |
| `place_order` | `confirmation_id` | Places the order, or asks for a second yes |
| `track_order` | `order_id` | Reads an order, the latest by default |
| `cancel_order` | `order_id` | Cancels an order before the kitchen starts, the latest by default |

A `confirmation_id` works once, for 5 minutes, and only while the cart stays the same. An order above ₹2,000 or over the budget needs a second yes with a new id.
