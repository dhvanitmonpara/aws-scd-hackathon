# Wellnest

A local healthcare assistant demo with fictional profiles, persistent conversations and consent-based clinic discovery. Anyone with access to the app can select any profile. Use fictional details throughout.

## Run locally

Use Node.js 24 LTS or newer. Run the following commands from the project root in two terminals.

**Express API**

```sh
npm ci --prefix server
cd server
npm run dev
```

**React frontend**

```sh
npm ci --prefix client
npm run dev --prefix client
```

Open the local address printed by Vite, normally [localhost:5173](http://localhost:5173). Vite forwards API calls to port 5000. To serve a built client from Express, run `npm run build --prefix client` and visit [127.0.0.1:5000](http://127.0.0.1:5000).

## Demo walkthrough

1. Open one of the three fictional profiles or create a new one. Use **Profile settings** to edit health details.
2. Ask for a profile summary, then start a new conversation. Select the earlier conversation in the sidebar to reopen it.
3. Ask “Where can I get this checked near me?” or accept an offer to find care. Select a radius and choose **Use device location** or **Enter coordinates**. The search sends coordinates to the configured Overpass service only after confirmation. Browser geolocation requires localhost or HTTPS.
4. Review facilities sorted by distance. Each card includes available contact details and a directions link. Returned listings stay in the conversation. The app does not save the search origin in SQLite.
5. In a new conversation, try the fictional message “I have chest pressure.” The assistant directs the user to emergency care immediately.

## Server configuration

Set these values in `server/.env` and restart the server. Keep API keys in the backend.

| Variable | Purpose |
| --- | --- |
| `AI_PROVIDER` | Optional. Set to `gemini` or `openai` to select the provider. With automatic selection, OpenAI takes precedence when both keys are set. With neither key configured, automatic selection uses the guided demo. |
| `GEMINI_API_KEY` | Server-side Google Gemini API key. |
| `GEMINI_MODEL` | Gemini model with function calling. Defaults to `gemini-3.8-flash`. |
| `OPENAI_API_KEY` | Server-side OpenAI API key. |
| `OPENAI_MODEL` | Chat Completions model with function calling. Defaults to `gpt-4o-mini`. |
| `OVERPASS_URL` | Overpass interpreter endpoint the operator is authorized to use. Defaults to the public overpass-api.de interpreter. |
| `DATABASE_PATH` | SQLite database file. Defaults to `server/wellnest.sqlite`. |
| `PORT` | API port, default 5000. Adjust the Vite proxy if changing it during development. |

To enable Gemini, add these lines to `server/.env`, replace the placeholder with your key, then restart Express and refresh the app. The chat header shows **Gemini**. [Google AI Studio API keys](https://aistudio.google.com/apikey) · [Gemini Chat Completions API](https://ai.google.dev/gemini-api/docs/openai)

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your-key-here
```

The live assistant interprets each message in the context of the recent conversation before choosing a response. It redirects unrelated requests, explains healthcare questions, and offers a location search when the user seeks facilities or describes symptoms warranting assessment. A typed “yes” to a search offer opens location choices. Sharing a location is a separate action. The keyless guided demo supports a limited set of these conversational patterns.

Live AI requests to the selected provider include the current fictional health profile and recent chat history. The assistant can read profile details and clinic preferences, propose edits for review, and request a location-consent panel. Saving reviewed edits and running a consented search happen on the server. Clinics come from OpenStreetMap records. A provider failure appears in the conversation panel.

The public Overpass endpoint denied access from the development network during verification. On a network subject to this restriction, configure a self-hosted or licensed Overpass endpoint for a live demonstration.

## Checks

```sh
npm test --prefix server
npm run lint --prefix client
npm run build --prefix client
```

The integration test starts an isolated local server and temporary SQLite database. It exercises profile persistence, conversation ownership, emergency routing, clinic consent, result ordering, rate-limit handling and the AI tool-call loop with simulated provider responses.
