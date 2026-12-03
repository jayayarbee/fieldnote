# Fieldnote

Fieldnote is a general-purpose Gemini chatbot built with Next.js, React, and Tailwind CSS.

## Run locally

1. Install Node.js 20.9 or newer and run `npm ci`.
2. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to your [Google AI Studio API key](https://aistudio.google.com/apikey). Leave the key in the ignored local file.
3. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).
4. Run `npm run build` to check the production build.

The browser keeps the chat in memory and sends the current conversation to the Next.js route at `/api/chat`. The route calls Gemini with a server-side system prompt and credential. New Chat and a page refresh clear the conversation. Replies support Markdown, including code fences, lists, and tables.

## Verify conversation memory

Send “I’m planning a trip to Kochi. Remember that I prefer quiet places.” Then send “Suggest three places in that city and explain each in a Markdown list.” Check that the reply uses both details.
