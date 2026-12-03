const systemPrompt = "You are Fieldnote, a general-purpose assistant. Give accurate, clear answers. Use earlier turns to answer follow-up questions. Ask for clarification when needed and acknowledge uncertainty. Use Markdown for lists, headings, tables, and fenced code where helpful."

export async function POST(request) {
  const body = await request.json().catch(() => null)
  const messages = body?.messages

  if (!Array.isArray(messages) || !messages.length || messages.length % 2 === 0 ||
      messages.some((message, index) =>
        message?.role !== (index % 2 ? "assistant" : "user") ||
        typeof message.text !== "string" || !message.text.trim())) {
    return Response.json({ error: "Send a valid conversation ending in a user message." }, { status: 400 })
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return Response.json({ error: "Gemini is not configured. Add GEMINI_API_KEY to .env.local and restart the app." }, { status: 503 })
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"
  const contents = messages.map(({ role, text }) => ({
    role: role === "assistant" ? "model" : "user",
    parts: [{ text }],
  }))

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ contents, system_instruction: { parts: [{ text: systemPrompt }] } }),
        signal: AbortSignal.timeout(60_000),
      },
    )
    if (response.status === 429) {
      return Response.json({ error: "Gemini’s request limit was reached. Wait a moment and retry, or check your quota." }, { status: 429 })
    }
    if (response.status === 401 || response.status === 403) {
      return Response.json({ error: "Gemini denied access. Check the API key and its project permissions." }, { status: 502 })
    }
    if (!response.ok) {
      console.error("Gemini returned HTTP", response.status)
      return Response.json({ error: "Gemini could not complete the request. Try again or check the model configuration." }, { status: 502 })
    }

    const result = await response.json()
    const reply = result.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("").trim()
    if (!reply) {
      return Response.json({ error: "Gemini returned no text. Try rephrasing your message." }, { status: 502 })
    }

    return Response.json({ reply })
  } catch (error) {
    const timedOut = error.name === "TimeoutError"
    return Response.json({
      error: timedOut ? "Gemini took too long to reply. Try again." : "Could not reach Gemini. Try again.",
    }, { status: timedOut ? 504 : 502 })
  }
}
