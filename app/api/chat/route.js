import { models } from "../../models.js"
import { createSupabase } from "../../supabase.js"
import { readNewChatReply } from "../../chat-title.js"

export const maxDuration = 90

const systemPrompt = "You are Fieldnote, a general-purpose assistant. Give accurate, clear answers. Use earlier turns to answer follow-up questions. Ask for clarification when needed and acknowledge uncertainty. Use Markdown for lists, headings, tables, and fenced code where helpful. Format math with LaTeX using single dollar signs for inline formulas and double dollar signs on separate lines for display equations. Use unescaped underscores for subscripts inside math."
const titleInstruction = "For this first turn, begin with FIELDNOTE_TITLE: followed by a short, descriptive plain-text title based on the topic of the user's question and your answer. Summarize the topic in two to six words. Then add a blank line and give your full answer in Markdown."

async function verifyOwner(request) {
  const ownerId = process.env.FIELDNOTE_OWNER_USER_ID?.trim().toLowerCase()
  if (!ownerId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ownerId)) {
    return { rejection: Response.json({ error: "The Fieldnote owner account has not been configured." }, { status: 503 }) }
  }
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return { rejection: Response.json({ error: "Sign in to use Fieldnote." }, { status: 401 }) }
  const db = createSupabase({
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  if (!db) return { rejection: Response.json({ error: "Chat storage is not configured." }, { status: 503 }) }
  const { data: { user }, error: authError } = await db.auth.getUser(token)
  if (authError || !user) return { rejection: Response.json({ error: "Sign in again to continue." }, { status: 401 }) }
  if (user.is_anonymous || user.id.toLowerCase() !== ownerId) {
    return { rejection: Response.json({ error: "Fieldnote is restricted to its owner account." }, { status: 403 }) }
  }
  return { db, user }
}

export async function GET(request) {
  const { rejection } = await verifyOwner(request)
  return rejection ?? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request) {
  const { rejection, db, user } = await verifyOwner(request)
  if (rejection) return rejection

  const body = await request.json().catch(() => null)
  const question = typeof body?.text === "string" ? body.text.trim() : ""
  if (!question || question.length > 12000) {
    return Response.json({ error: "Enter a message of up to 12,000 characters." }, { status: 400 })
  }
  let chat
  if (body.chatId != null) {
    if (typeof body.chatId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.chatId) || !Number.isInteger(body.revision)) {
      return Response.json({ error: "Choose a valid saved chat." }, { status: 400 })
    }
    const { data, error } = await db.from("chats").select("id, provider, messages, revision")
      .eq("id", body.chatId).eq("user_id", user.id).maybeSingle()
    if (error) return Response.json({ error: "Could not load the chat." }, { status: 503 })
    if (!data) return Response.json({ error: "This chat is no longer available." }, { status: 404 })
    if (data.revision !== body.revision) {
      return Response.json({ error: "This chat changed elsewhere. Reopen it before retrying." }, { status: 409 })
    }
    chat = data
  }
  const messages = [...(chat?.messages ?? []), { role: "user", text: question }]
  const provider = models.find(({ id }) => id === (chat?.provider ?? body.provider ?? "gemini"))

  if (!provider) {
    return Response.json({ error: chat ? "This chat’s model is no longer available. Start a new chat to continue." : "Choose a supported model." }, { status: 400 })
  }

  if (!Array.isArray(messages) || !messages.length || messages.length % 2 === 0 ||
      messages.some((message, index) =>
        message?.role !== (index % 2 ? "assistant" : "user") ||
        typeof message.text !== "string" || !message.text.trim())) {
    return Response.json({ error: "Send a valid conversation ending in a user message." }, { status: 400 })
  }

  const name = provider.label.split(" · ")[0]
  const prefix = provider.id.toUpperCase()
  const keyName = `${prefix}_API_KEY`
  const apiKey = process.env[keyName]?.trim()
  if (!apiKey) {
    return Response.json({ error: `${name} needs an API key. Add ${keyName} to .env.local and restart the app.` }, { status: 503 })
  }

  const model = process.env[`${prefix}_MODEL`]?.trim() || provider.defaultModel
  const isGemini = provider.id === "gemini"
  const url = isGemini
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    : "https://api.groq.com/openai/v1/chat/completions"
  const auth = isGemini ? { "x-goog-api-key": apiKey } : { Authorization: `Bearer ${apiKey}` }
  const context = messages.slice(-41)
  const instructions = chat ? systemPrompt : `${systemPrompt}\n\n${titleInstruction}`
  const payload = isGemini ? {
    contents: context.map(({ role, text }) => ({
      role: role === "assistant" ? "model" : "user",
      parts: [{ text }],
    })),
    system_instruction: { parts: [{ text: instructions }] },
  } : {
    model,
    messages: [
      { role: "system", content: instructions },
      ...context.map(({ role, text }) => ({ role, content: text })),
    ],
    reasoning_effort: "none",
    reasoning_format: "hidden",
  }

  try {
    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60_000),
    }
    let response = await fetch(url, options)
    if (isGemini && response.status === 503) {
      await response.body?.cancel()
      await new Promise((resolve) => setTimeout(resolve, 1000))
      response = await fetch(url, options)
    }
    if (response.status === 503) {
      return Response.json({
        error: `${name} is temporarily unavailable. Try again in a moment, or start a new chat with another model.`,
      }, { status: 503 })
    }
    if (response.status === 429) {
      return Response.json({ error: `${name} hit its request limit. Wait a moment and retry, or check your quota.` }, { status: 429 })
    }
    if (response.status === 401 || response.status === 403) {
      return Response.json({ error: `${name} denied access. Check the API key and its project permissions.` }, { status: 502 })
    }
    if (response.status === 404) {
      return Response.json({ error: `${name} could not find the configured model. Check ${prefix}_MODEL and your project’s model access.` }, { status: 502 })
    }
    if (!response.ok) {
      console.error(name, "returned HTTP", response.status)
      return Response.json({ error: `${name} could not complete the request. Try again or check the model configuration.` }, { status: 502 })
    }

    const result = await response.json()
    const text = isGemini ? result.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("") : result.choices?.[0]?.message?.content
    const rawReply = typeof text === "string" ? text.trim() : ""
    const { title, reply } = chat ? { reply: rawReply } : readNewChatReply(rawReply)
    if (!reply) {
      return Response.json({ error: `${name} returned no text. Try rephrasing your message.` }, { status: 502 })
    }

    const savedMessages = [...messages, { role: "assistant", text: reply }]
    const savedChat = chat
      ? db.from("chats").update({ messages: savedMessages, revision: chat.revision + 1, updated_at: new Date().toISOString() })
        .eq("id", chat.id).eq("user_id", user.id).eq("revision", chat.revision)
      : db.from("chats").insert({ user_id: user.id, provider: provider.id, title, messages: savedMessages })
    const { data, error } = await savedChat.select("id, title, provider, revision").maybeSingle()
    if (error) return Response.json({ error: "Could not save this reply. Try again." }, { status: 503 })
    if (!data) return Response.json({ error: "This chat changed elsewhere. Reopen it before retrying." }, { status: 409 })
    return Response.json({ reply, chat: data })
  } catch (error) {
    const timedOut = error.name === "TimeoutError"
    return Response.json({
      error: timedOut ? `${name} took too long to reply. Try again.` : `Could not reach ${name}. Try again.`,
    }, { status: timedOut ? 504 : 502 })
  }
}
