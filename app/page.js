"use client"

import { useEffect, useRef, useState } from "react"
import Markdown from "react-markdown"
import { markdownOptions } from "./markdown-options"
import { models } from "./models"
import { createSupabase } from "./supabase"
import { cleanChatTitle, maxTitleLength } from "./chat-title"

const suggestions = [
  { label: "Explore an idea", prompt: "Explain how solar panels work", mark: "✷" },
  { label: "Make a plan", prompt: "Help me plan a productive week", mark: "▤" },
  { label: "Learn by example", prompt: "Show me a Python example with a code block", mark: "⌘" },
]

export default function ChatPage() {
  const [db, setDb] = useState(undefined)
  const [session, setSession] = useState(undefined)
  const [authMessage, setAuthMessage] = useState("")
  const [authBusy, setAuthBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [access, setAccess] = useState(null)

  useEffect(() => {
    const client = createSupabase()
    setDb(client)
    if (!client) return
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => subscription.unsubscribe()
  }, [])

  const accessToken = session?.access_token
  const userId = session?.user.id
  useEffect(() => {
    if (!accessToken) return
    const controller = new AbortController()
    async function checkOwner() {
      try {
        const response = await fetch("/api/chat", {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
          signal: controller.signal,
        })
        const error = response.ok ? "" : (await response.json()).error
        if (!controller.signal.aborted) setAccess({ userId, error })
      } catch {
        if (!controller.signal.aborted) setAccess({ userId, error: "Could not check access. Refresh and try again." })
      }
    }
    checkOwner()
    return () => controller.abort()
  }, [accessToken, userId])

  async function authenticate(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const credentials = { email: fields.get("email"), password: fields.get("password") }
    setAuthBusy(true)
    setAuthMessage("")
    try {
      const result = await db.auth.signInWithPassword(credentials)
      if (result.error) throw result.error
    } catch (failure) {
      setAuthMessage(failure.message)
    } finally {
      setAuthBusy(false)
    }
  }

  if (db && session && access?.userId === userId && !access.error) {
    return <ChatWorkspace key={session.user.id} db={db} />
  }

  return (
    <main className="signin-shell">
      <div className="signin-spread">
        <header className="signin-cover">
          <span aria-hidden="true" className="signin-imprint">✷</span>
          <div className="signin-brand">
            <p className="text-sm font-semibold tracking-widest uppercase">Private chatbot</p>
            <h1 className="mt-3 font-serif text-[clamp(3rem,10vw,6rem)] leading-none tracking-[-0.07em]">Fieldnote</h1>
            <p className="mt-4 max-w-64 text-[#f7dacc]">Explore ideas with Gemini and Qwen, then pick up where you left off.</p>
          </div>
        </header>
        <section className="signin-panel" aria-labelledby="signin-title">
          <h2 id="signin-title" className="font-serif text-[clamp(2rem,5vw,3rem)] leading-tight tracking-tight">Sign in</h2>
          <p className="mt-2 mb-6 text-stone-700">Use your owner account to open your chats.</p>
      {db === null ? (
        <p className="text-sm" role="alert">Chat storage needs a Supabase project. Follow the README to configure this installation.</p>
      ) : session === undefined ? (
        <p className="mt-4" role="status">Checking your session…</p>
      ) : session ? (
        <div className="mt-4 grid gap-3 rounded-xl border border-stone-300 bg-white p-5">
          {access?.userId === userId ? <p role="alert">{access.error}</p> : <p role="status">Checking access…</p>}
          <button onClick={() => db.auth.signOut({ scope: "local" })}
            className="justify-self-start rounded-lg border border-stone-400 px-4 py-2 font-semibold">Sign out</button>
        </div>
      ) : (
        <form onSubmit={authenticate} className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-semibold">Email
            <input name="email" type="email" autoComplete="email" required className="signin-input" />
          </label>
          <div className="grid gap-1.5">
            <label htmlFor="owner-password" className="text-sm font-semibold">Password</label>
            <div className="relative">
              <input id="owner-password" name="password" type={showPassword ? "text" : "password"}
                autoComplete="current-password" required className="signin-input pr-18" />
              <button type="button" aria-controls="owner-password" aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-1 right-1 rounded-md px-3 text-sm font-semibold text-[#783820] hover:bg-[#f6e6dc]">
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <button disabled={authBusy} className="mt-1 min-h-12 rounded-lg bg-[#412820] px-4 py-2 font-semibold text-white hover:bg-[#633c2e] disabled:opacity-65">
            {authBusy ? "Signing in…" : "Sign in"}
          </button>
          {authMessage && <p role="alert" className="rounded-lg bg-[#f9ded5] px-3 py-2 text-sm text-[#702d20]">{authMessage}</p>}
        </form>
      )}
        </section>
      </div>
    </main>
  )
}

function ChatWorkspace({ db }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState("")
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  const [provider, setProvider] = useState(models[0].id)
  const [chat, setChat] = useState(null)
  const [history, setHistory] = useState([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyError, setHistoryError] = useState("")
  const [rename, setRename] = useState(null)
  const [busy, setBusy] = useState(true)
  const inFlight = useRef(false)
  const lastTurn = useRef(null)
  const input = useRef(null)
  const activeModel = models.find(({ id }) => id === provider)

  useEffect(() => {
    let active = true
    db.from("chats").select("id, title, provider").order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setHistoryError("Could not load saved chats.")
        else setHistory((current) => [...current, ...data.filter((item) => !current.some(({ id }) => id === item.id))])
        setBusy(false)
      })
    return () => { active = false }
  }, [db])

  async function manageChat(chatId, action) {
    if (inFlight.current || busy) return
    setBusy(true)
    setHistoryError("")
    try {
      if (action === "delete") {
        if (!window.confirm("Permanently delete this chat?")) return
        const { error } = await db.from("chats").delete().eq("id", chatId)
        if (error) throw error
        setHistory((current) => current.filter(({ id }) => id !== chatId))
        if (chat?.id === chatId) reset()
      } else {
        const { data, error } = await db.from("chats").select("id, title, provider, revision, messages")
          .eq("id", chatId).single()
        if (error) throw error
        setChat(data)
        setMessages(data.messages)
        setProvider(data.provider)
        setDraft("")
        setError("")
        setHistoryOpen(false)
      }
    } catch {
      setHistoryError(action === "delete" ? "Could not delete the chat." : "Could not reopen the chat.")
    } finally {
      setBusy(false)
    }
  }

  async function saveTitle(event) {
    event.preventDefault()
    if (inFlight.current || busy || !rename) return
    const title = cleanChatTitle(rename.title)
    if (!title) {
      setHistoryError("Enter a chat title.")
      return
    }

    setBusy(true)
    setHistoryError("")
    try {
      const { data, error } = await db.from("chats")
        .update({ title }).eq("id", rename.id).select("id, title").single()
      if (error) throw error
      setHistory((current) => current.map((item) => item.id === data.id ? { ...item, title: data.title } : item))
      setChat((current) => current?.id === data.id ? { ...current, title: data.title } : current)
      setRename(null)
    } catch {
      setHistoryError("Could not save the chat title. Try again.")
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    lastTurn.current?.scrollIntoView({ block: "end" })
  }, [messages, pending, error])

  async function send(text) {
    const question = text.trim()
    if (!question || !activeModel || inFlight.current || busy) return

    inFlight.current = true
    const next = [...messages, { role: "user", text: question }]
    setDraft("")
    setPending(question)
    setError("")

    try {
      const { data } = await db.auth.getSession()
      if (!data.session) throw new Error("Sign in again to continue.")
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ provider, text: question, chatId: chat?.id, revision: chat?.revision }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || typeof result?.reply !== "string" || !result.chat) {
        throw new Error(result?.error || "The chat server could not reply. Try again.")
      }
      setMessages([...next, { role: "assistant", text: result.reply }])
      setChat(result.chat)
      setHistory((current) => [result.chat, ...current.filter(({ id }) => id !== result.chat.id)])
    } catch (failure) {
      setError(failure.message)
      setDraft(question)
    } finally {
      inFlight.current = false
      setPending("")
    }
  }

  function reset() {
    setChat(null)
    if (!activeModel) setProvider(models[0].id)
    setHistoryOpen(false)
    setMessages([])
    setDraft("")
    setError("")
    input.current?.focus()
  }

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="field-header relative z-10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-lg bg-[#f4a58c] text-2xl text-[#241e1b]">✷</span>
            <div>
              <p className="text-lg leading-tight font-bold">Fieldnote</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Chat model" value={provider} disabled={busy || !!pending || !!chat}
            title={messages.length ? "Start a new chat to switch models" : "Choose a chat model"}
            onChange={(event) => { setProvider(event.target.value); setError("") }}
            className="rounded-lg border border-white/35 bg-[#29221f] px-3 py-2 text-sm font-semibold disabled:opacity-65">
            {!activeModel && <option value={provider}>Archived model</option>}
            {models.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
          <button onClick={reset} disabled={busy || !!pending || (!chat && !draft && !error)}
            className="rounded-lg border border-white/35 px-4 py-2 text-sm font-semibold enabled:hover:bg-white/10 disabled:opacity-50">
            New chat
          </button>
          <button aria-expanded={historyOpen} aria-controls="saved-chats" onClick={() => { setHistoryOpen(!historyOpen); setRename(null) }}
            className="rounded-lg border border-white/35 px-3 py-2 text-sm font-semibold hover:bg-white/10">History</button>
          <button disabled={busy || !!pending} onClick={async () => {
            const { error } = await db.auth.signOut({ scope: "local" })
            if (error) setError("Could not sign out. Try again.")
          }} className="px-2 py-2 text-sm font-semibold underline">Sign out</button>
          </div>
        </div>
        <aside id="saved-chats" aria-label="Chat history" hidden={!historyOpen}
          className="absolute inset-x-0 top-full mx-auto max-h-[55dvh] max-w-5xl overflow-y-auto border border-stone-300 bg-[#fffaf5] p-4 text-[#29221f] shadow-lg">
          <h2 className="mb-2 font-bold">Saved chats</h2>
          {historyError && <p role="alert" className="mb-2 text-red-900">{historyError}</p>}
          {!history.length && <p className="text-sm">Completed conversations appear here.</p>}
          <ul>
            {history.map(({ id, title, provider: savedProvider }) => (
              <li key={id} className="border-t border-stone-200">
                {rename?.id === id ? (
                  <form onSubmit={saveTitle} className="flex flex-wrap items-center gap-2 p-2">
                    <input aria-label="Chat title" autoFocus value={rename.title} maxLength={maxTitleLength}
                      disabled={busy} onChange={(event) => setRename({ id, title: event.target.value })}
                      onKeyDown={(event) => { if (event.key === "Escape" && !busy) setRename(null) }}
                      className="min-w-32 flex-1 rounded-md border border-stone-400 bg-white px-2 py-1.5" />
                    <button disabled={busy || !!pending} className="rounded-md bg-[#412820] px-3 py-1.5 text-sm font-semibold text-white">Save</button>
                    <button type="button" disabled={busy} onClick={() => setRename(null)}
                      className="px-2 py-1.5 text-sm underline">Cancel</button>
                  </form>
                ) : <div className="flex items-center gap-2">
                <button disabled={busy || !!pending} onClick={() => manageChat(id, "open")}
                  aria-current={chat?.id === id ? "true" : undefined}
                  className="min-w-0 flex-1 truncate p-2 text-left hover:bg-[#f7d5c7]">
                  {title}<span className="block text-sm text-stone-600">{models.find((model) => model.id === savedProvider)?.label ?? "Archived model"}</span>
                </button>
                <button disabled={busy || !!pending} onClick={() => { setHistoryError(""); setRename({ id, title }) }}
                  aria-label={`Rename ${title}`} className="p-2 text-sm underline">Rename</button>
                <button disabled={busy || !!pending} onClick={() => manageChat(id, "delete")}
                  aria-label={`Delete ${title}`} className="p-2 text-sm text-red-900 underline">Delete</button>
                </div>}
              </li>
            ))}
          </ul>
        </aside>
      </header>
      <main className="overflow-y-auto">
        {!messages.length && !pending && !error ? (
          <section className="mx-auto flex min-h-full max-w-5xl flex-col justify-center px-4 py-7 sm:px-8 sm:py-12">
            <div className="journal-cover">
              <div className="cover-print" aria-hidden="true">✷</div>
              <h1 className="relative max-w-2xl font-serif text-[clamp(2.65rem,7vw,5.5rem)] leading-[0.97] tracking-[-0.055em]">What’s on<br />your mind?</h1>
              <p className="relative mt-5 max-w-xs text-[#583126]">Ask a question or start with one of these prompts.</p>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {suggestions.map(({ label, prompt, mark }) => (
                <button key={label} disabled={busy} onClick={() => send(prompt)} className="prompt-card">
                  <span aria-hidden="true" className="prompt-mark">{mark}</span>
                  <span className="block font-bold">{label}</span>
                  <span className="mt-1 block text-sm text-stone-700">{prompt}</span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section role="log" aria-label="Conversation" className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8">
            {[...messages, ...(pending ? [{ role: "user", text: pending }] : [])].map(({ role, text }, index) => (
              <article key={index} className={role === "user"
                ? "ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-[#f6c3b0] px-4 py-3 sm:max-w-[80%]"
                : "min-w-0 rounded-2xl rounded-tl-sm border border-[#d5cdc3] bg-white px-4 py-4 sm:px-6"}>
                <p className="mb-2 text-sm font-semibold text-[#783820]">{role === "user" ? "You" : "Fieldnote"}</p>
                {role === "user" ? <p className="whitespace-pre-wrap wrap-anywhere">{text}</p> : (
                  <div className="markdown overflow-x-auto wrap-anywhere">
                    <Markdown {...markdownOptions}>{text}</Markdown>
                  </div>
                )}
              </article>
            ))}
            {pending && <p className="text-sm text-stone-600">Waiting for {activeModel?.label.split(" · ")[0]}…</p>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-900">{error}</p>}
            <div ref={lastTurn} />
          </section>
        )}
      </main>
      <footer className="border-t border-[#d5cdc3] bg-[#f5f1e9]">
        <form onSubmit={(event) => { event.preventDefault(); send(draft) }}
          className="mx-auto max-w-5xl px-4 py-3 sm:px-8 sm:py-4">
          {!activeModel && <p className="mb-2 text-sm">This model was retired. Start a new chat to send a message.</p>}
          <div className="flex items-center gap-2 rounded-xl border border-[#aa9b8e] bg-white p-2 focus-within:border-[#783820]">
            <textarea ref={input} rows={2} value={draft} onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form.requestSubmit()
                }
              }}
              aria-label="Message" placeholder="Write a message…" readOnly={!!pending || !activeModel} maxLength={12000}
              className="min-w-0 flex-1 resize-none px-2 py-1 text-base outline-none" />
            <button type="submit" disabled={busy || !activeModel || !draft.trim() || !!pending}
              className="rounded-lg bg-[#29221f] px-5 py-2.5 text-sm font-semibold text-white enabled:hover:bg-[#783820] disabled:opacity-50">
              Send
            </button>
          </div>
        </form>
      </footer>
    </div>
  )
}
