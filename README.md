# Twiggy and Genie

**Twiggy** is a food delivery service for six Indian cities: accounts, restaurants, a cart, orders, a REST API and an MCP server.

People order by themselves, with search, menus and checkout, or with Genie. Both use the same cart, so an order can start one way and finish the other.

**Genie** is the chat agent inside Twiggy. It orders food only through Twiggy's MCP tools, and only after the user says yes to a preview.

Diet, allergen, budget and confirmation rules are enforced by the server, not by the AI. They are the same at checkout.

| Folder | Contents |
|---|---|
| `backend/` | FastAPI app, MCP server, Genie (`app/genie/`), database models, tests |
| `web/` | Next.js web app ([README](web/README.md)) |
| `docs/` | [API contract](docs/API_CONTRACT.md) |
| `data/` | Sample restaurants and dishes |

The MCP tools also work with any other MCP client.

## Run it

You need Python 3.12, Node.js 20.11 or newer, and a Postgres database such as Neon.

Create `backend/.env`:

| Name | Meaning |
|---|---|
| `DATABASE_URL` | Postgres address, starting with `postgresql://` |
| `JWT_SECRET` | A long random string that signs login tokens |
| `MCP_ALLOWED_HOSTS` | Optional. Hosts that may serve `/mcp`, separated by commas. The default is `localhost,127.0.0.1,[::1]` |
| `GEMINI_API_KEY` | Key for Gemini. Without it everything works except Genie |
| `GENIE_MODEL` | Optional. The default is `gemini-3.5-flash-lite` |
| `GENIE_FALLBACK_MODEL` | Optional. Used when the first model keeps failing |
| `MCP_URL` | Optional. Where Genie finds the MCP server. The default is `http://127.0.0.1:8000/mcp` |

When you deploy, set `MCP_ALLOWED_HOSTS` to the public host name without `https://`, plus the host in `MCP_URL`, such as `twiggy.example.com,127.0.0.1`. Any other host gets a 421 error, Genie included. If the server doesn't run on port 8000, set `MCP_URL` too.

Start the backend, on Windows:

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python scripts/seed.py
python scripts/setup_genie.py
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

## How Genie works

`POST /api/chat` runs one message through a small LangGraph graph and streams the events in the [API contract](docs/API_CONTRACT.md).

1. **check_reply** is plain code. A plain yes to the preview on the screen places the order, and a plain no closes it. A message with nothing concrete gets one question. Everything else goes on.
2. **think** lets Gemini answer or pick tools. It is never offered `place_order`.
3. **use_tools** runs them through the MCP server as the signed-in user, up to 8 per message.

Plain code around Gemini decides what may change:

- **One question.** "Something nice" or "bhook lagi hai" names no dish, taste, price, time or place, so Genie asks one question with four answers to tap, without calling Gemini. A waiting preview closes, so a later "yes" can't place it. If the next message is just as open, it shows options instead of asking again. A message with a word that code doesn't know always goes to Gemini.
- **Language.** Code reads it from the latest message and tells Gemini. "Yes", "2" or a dish name keeps the earlier one. If an English message still gets a Hindi or Hinglish reply, code replaces it and keeps the refusals, allergies and reasons. A sentence that is the only one to name an allergen stays, whatever its language.
- **Options first.** A taste, mood or budget shows up to 5 ranked dishes and adds nothing. A named dish with one match is added. "You choose" adds the top one and says why. If what the user asked for isn't found, Genie never chooses a substitute. "Something else" and "cheaper" show dishes not seen before, and leave the cart alone.
- **Swaps.** The old dish goes only after the new one is in the cart.
- **Price limits.** "Under 150", "300 ke andar" and "budget 500" are read from the user's words and applied to every search and preview, whatever Gemini passes. Only the user's words can raise or remove them.
- **Empty results.** The search says why, such as "6 Chinese dishes match, but all contain soy". Code makes sure the reply holds that reason. Genie may then search twice more in that message.
- **"Make it two."** Genie reads the real cart first, because dishes may have been added by hand, and asks when it isn't clear which dish is meant.
- **Allergies.** One told only to Genie is enforced in that chat. A button offers to save it to the profile, and only that tap does.

Conversations are kept in Postgres, in tables made by `scripts/setup_genie.py`. Each message logs its tool calls, tokens and time as one line that starts with `turn`, and saves them as a [turn record](#turn-records).

## Run the evals

`evals/run_evals.py` sends the 40 requests in `data/intents.json` to a running server, as the web app would, and judges the answers from the raw data files. Start the server, then run this from `backend/`:

```bash
python evals/run_evals.py --base-url http://127.0.0.1:8000
```

- `--ids 1,4,6` or `--limit 5` runs only some of them
- `--delay 4` waits that many seconds before each message, for the free Gemini limit
- `--resume` continues a run that stopped

The simulated user says yes to previews, answers questions, and picks the first option when options are shown.

Each run is saved in `evals/results/` as JSON and Markdown, and old runs are never replaced. Prices are in `app/genie/prices.json`. Every intent makes a test user, which stays in the database.

### Results

Each run covers all 40 requests once, on 2026-12-26. Nothing was rerun for a better number.

| | Baseline `130322` | Second run `190313` |
|---|---|---|
| Task success | 39 of 40 (97.5%) | 35 of 40 (87.5%) |
| Constraint violations | 0 | 0 |
| Tool calls per task | 6.17 | 4.40 |
| Time per turn, average | 4.96 s | 5.29 s |
| Time per turn, p95 | 11.02 s | 11.96 s |
| Tokens per task | 16,533 in, 137 out | 13,383 in, 92 out |
| Cost per task | $0.004942 | $0.004246 |

**Two things changed between the runs**, so the difference can't be put down to one of them. Genie now shows options instead of choosing for the user, and the simulated user now picks the first option. No expectation and no judging rule changed.

**The baseline failure** was id 34, "a dessert under 150" in Hyderabad. No dish there suits that user for ₹150, and Gemini raised the limit to ₹200 by itself, then ordered a ₹184 dish. Now code reads the limit from the user's words and applies it to every search and preview, whatever Gemini passes.

**Failures in the second run:**

| Id | Request | What happened | Since then |
|---|---|---|---|
| 4 | something nice | Showed options instead of asking a question first, against its prompt | Code asks now. Not measured again |
| 6 | order from Spice House 7, whatever they recommend | That restaurant wasn't found, so it chose a dish from another one without saying so | "You choose" no longer covers dishes from a wider search. They are shown as options |
| 19, 33 | egg fried rice please | Every match contains egg, which the user avoids. Gemini garbled that reason and offered nothing else | Code now puts the search's own reason in the reply |
| 34 | a dessert under 150 | It said nothing fits and offered the closest dish, ₹184. The simulated user picks the first option, so it took it, and said yes twice | Works as intended, but still counts as a failure |

The fixes for 6, 19 and 33 came after the run, together with fixes from a code review: how limits and Hindi dish names are read, two dishes in one message, and never adding a dish twice. All have their own tests, but no eval run covers them yet. Two more notes on the second run: no order went above ₹2,000, so it didn't try the second yes for large orders, and other tests used the same machine and database during the last tasks, which may have slowed them.

## Turn records

Every message to Genie saves one row in `genie_turns`: model, Gemini requests, tokens, tool names and times, duration, error and cost. Failed and stopped turns are saved too. The row never holds the message, tool inputs or results, or any login token or key. It is saved in the background, and if that fails, the server logs a warning and the reply goes on.

The row's id is also in the `turn` log line and in the `turn_id` of an `error` event, so one id leads from an error to its log and its cost. Costs use the Gemini prices in `app/genie/prices.json`, which holds their source and date, as do the evals.

```bash
python scripts/show_turns.py
```

This prints the last 20 turns, then the totals and the average cost per turn over all of them. `scripts/setup_genie.py` makes the table.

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

Treat a token like a password.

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
| `search_restaurants` | `query`, `cuisine`, `restaurant_id`, `veg_only`, `jain_only`, `max_price`, `min_spice`, `max_spice`, `min_rating`, `max_eta`, `exclude_allergens`, `exclude_dish_ids`, `sort_by=best` | Finds up to 5 ranked dishes the user can order now, each with a reason. If none fit, it says why and gives the closest one above `max_price` |
| `get_menu` | `restaurant_id` | Reads a whole menu and says why a dish doesn't suit the user |
| `add_to_cart` | `dish_id`, `quantity=1`, `start_new_cart=false` | Adds a dish. One cart holds one restaurant |
| `update_cart_item` | `dish_id`, `quantity` | Sets the quantity. 0 removes the dish |
| `view_cart` | | Reads the cart |
| `preview_order` | `budget` | Checks the cart and returns the bill with a `confirmation_id`. `budget` can only lower the current one |
| `place_order` | `confirmation_id` | Places the order, or asks for a second yes |
| `track_order` | `order_id` | Reads an order, the latest by default |
| `cancel_order` | `order_id` | Cancels an order before the kitchen starts, the latest by default |

A `confirmation_id` works once, for 5 minutes, and only while the cart stays the same. An order above ₹2,000 or over the budget needs a second yes with a new id.

## Known limits

- `POST /api/eval/token` gives a token to anyone, because the project brief requires it. Each token is a new test user, and can't reach anyone else's data.
- Logging out doesn't cancel a token. It works until it expires, after 7 days.
- An allergy mentioned in chat can't be taken back in that chat. Start a new chat instead.
- An allergy mentioned only in chat isn't known to search, menus and checkout until the user taps the button that saves it.
