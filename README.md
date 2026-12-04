# Fieldnote

Fieldnote is a private, single-owner chatbot for exploring ideas, asking questions, and returning to saved conversations. It supports Gemini Flash-Lite through Google and Qwen through Groq.

## Features

| Feature | What it does |
| --- | --- |
| **Model picker** | Choose Gemini or Qwen when starting a chat. Each conversation keeps its selected model, and a new chat lets you switch. |
| **Conversation memory** | Supabase Postgres stores the selected model and all completed turns. When you continue a chat, Fieldnote sends up to 20 previous turns plus the latest question to that model. |
| **Saved history** | Reopen conversations after refreshing or signing in on another device. Start a new chat while keeping older ones in History, or delete a conversation you no longer need. |
| **Context-based titles** | The selected model suggests a short title from the topic of the first exchange. Fieldnote keeps the title separate from the reply and uses “Untitled chat” if the model omits it. |
| **Custom titles** | Rename any saved chat from History. The title is saved in Supabase and persists across refreshes and future replies. |
| **Markdown replies** | Displays headings, lists, tables, links, blockquotes, and fenced code blocks. |
| **Math rendering** | Uses KaTeX for inline LaTeX and display equations. It handles single-line and multiline math blocks and normalizes escaped braced subscripts inside formulas. Wide equations and code blocks can scroll horizontally. |
| **Responsive interface** | The journal-inspired sign-in and chat layouts adapt to narrow screens. The chat includes prompt starters, a scrollable transcript, and a message composer. |
| **Request feedback** | Shows which model is generating a reply, restores the draft after a failure, and displays errors for quota, access, configuration, and timeouts. Gemini requests retry once after a temporary service error. |

## Access and data

The Next.js chat API verifies the Supabase session and checks the configured owner ID before calling either AI provider. Supabase row-level security restricts saved chats to their owner. AI provider keys stay on the server, and the selected provider receives the conversation context needed to generate each reply.

The server-side system prompt defines Fieldnote’s behavior and asks the models to use earlier context and format replies in Markdown and LaTeX. Conversation revisions protect saved history from stale updates when the same chat is open in more than one session.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Languages | JavaScript (ES modules), JSX, CSS, and SQL |
| Application | Next.js App Router, React, React DOM, and Node.js |
| Styling | Tailwind CSS and the Tailwind PostCSS plugin |
| Authentication and database | Supabase Auth, Supabase Postgres, and `@supabase/supabase-js` |
| AI providers | Gemini and Groq REST APIs, called using server-side `fetch` |
| Markdown and math | `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, and KaTeX |
| Tests | Node.js test runner and React server rendering |

## Screenshots

Captured on the deployed Fieldnote site.

| Screenshot | What it shows |
| --- | --- |
| [Working chat](docs/screenshots/01-working-chat.jpg) | A Qwen reply with a rendered LaTeX equation and a Markdown table |
| [Conversation memory](docs/screenshots/02-conversation-memory.jpg) | A follow-up that uses the pendulum length from an earlier message |
| [Saved chat history](docs/screenshots/03-saved-chat-history.jpg) | The contextual demo title and its Rename and Delete controls |
| [Owner sign-in](docs/screenshots/04-owner-sign-in.jpg) | The sign-in screen with blank credentials |
| [Model selection](docs/screenshots/05-model-selection.jpg) | A new chat with Gemini selected |

![Fieldnote showing a rendered pendulum equation and Markdown table](docs/screenshots/01-working-chat.jpg)
