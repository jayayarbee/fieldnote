"use client"

import { useEffect, useRef, useState } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"

const suggestions = [
  "Explain how solar panels work",
  "Help me plan a productive week",
  "Show me a Python example with a code block",
]

export default function ChatPage() {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState("")
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  const inFlight = useRef(false)
  const lastTurn = useRef(null)
  const input = useRef(null)

  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: "end" })
  }, [messages, pending, error])

  async function send(text) {
    const question = text.trim()
    if (!question || inFlight.current) return

    inFlight.current = true
    const next = [...messages, { role: "user", text: question }]
    setDraft("")
    setPending(question)
    setError("")

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || typeof data?.reply !== "string") {
        throw new Error(data?.error || "The chat server could not reply. Try again.")
      }
      setMessages([...next, { role: "assistant", text: data.reply }])
    } catch (failure) {
      setError(failure.message)
      setDraft(question)
    } finally {
      inFlight.current = false
      setPending("")
    }
  }

  function reset() {
    setMessages([])
    setDraft("")
    setError("")
    input.current?.focus()
  }

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="border-b border-stone-300/80 bg-[#f8f7f2]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-[#123b30] text-xl text-[#e5f2cf]">✦</span>
            <div>
              <p className="text-lg leading-tight font-bold">Fieldnote</p>
              <p className="text-sm text-stone-600">Powered by Gemini</p>
            </div>
          </div>
          <button onClick={reset} disabled={!!pending || (!messages.length && !draft && !error)}
            className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold enabled:hover:bg-white disabled:opacity-50">
            New chat
          </button>
        </div>
      </header>
      <main className="overflow-y-auto">
        {!messages.length && !pending && !error ? (
          <section className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-4 py-12 sm:px-8">
            <h1 className="max-w-xl font-serif text-5xl leading-none tracking-tight text-[#123b30] sm:text-7xl">What’s on your mind?</h1>
            <p className="mt-5 text-stone-600">Ask a question or pick a prompt to get started.</p>
            <div className="mt-8 grid gap-2">
              {suggestions.map((title) => (
                <button key={title} onClick={() => send(title)}
                  className="rounded-xl border border-stone-300 bg-white/60 px-4 py-3 text-left text-sm font-semibold hover:border-[#123b30] hover:bg-white">
                  {title}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section role="log" aria-label="Conversation" className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8">
            {[...messages, ...(pending ? [{ role: "user", text: pending }] : [])].map(({ role, text }, index) => (
              <article key={index} className={role === "user"
                ? "ml-auto w-fit max-w-[90%] rounded-2xl bg-[#deebdc] px-4 py-3 sm:max-w-[80%]"
                : "min-w-0 rounded-2xl border border-stone-200 bg-white/70 px-4 py-4 sm:px-6"}>
                <p className="mb-2 text-sm font-semibold text-[#123b30]">{role === "user" ? "You" : "Fieldnote"}</p>
                {role === "user" ? <p className="whitespace-pre-wrap wrap-anywhere">{text}</p> : (
                  <div className="markdown overflow-x-auto wrap-anywhere">
                    <Markdown remarkPlugins={[remarkGfm]} skipHtml>{text}</Markdown>
                  </div>
                )}
              </article>
            ))}
            {pending && <p className="text-sm text-stone-600">Gemini is thinking…</p>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">{error}</p>}
            <div ref={lastTurn} />
          </section>
        )}
      </main>
      <footer className="border-t border-stone-300/80 bg-[#f8f7f2]">
        <form onSubmit={(event) => { event.preventDefault(); send(draft) }}
          className="mx-auto max-w-3xl px-4 py-4 sm:px-8">
          <div className="flex items-end gap-2 rounded-2xl border border-stone-300 bg-white p-2 focus-within:border-[#123b30]">
            <textarea ref={input} rows={2} value={draft} onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form.requestSubmit()
                }
              }}
              aria-label="Message" placeholder="Write a message…" readOnly={!!pending}
              className="min-w-0 flex-1 resize-none px-2 py-1 text-base outline-none" />
            <button type="submit" disabled={!draft.trim() || !!pending}
              className="rounded-xl bg-[#123b30] px-5 py-2.5 text-sm font-semibold text-white enabled:hover:bg-[#205541] disabled:opacity-50">
              Send
            </button>
          </div>
        </form>
      </footer>
    </div>
  )
}
