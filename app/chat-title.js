export const maxTitleLength = 80

export function cleanChatTitle(value) {
  return [...value.trim().replace(/\s+/g, " ")].slice(0, maxTitleLength).join("")
}

export function readNewChatReply(text) {
  const trimmed = text.trim()
  const titleLine = /^FIELDNOTE_TITLE:[ \t]*([^\r\n]*)(?:\r?\n|$)/i.exec(trimmed)
  return {
    title: titleLine ? cleanChatTitle(titleLine[1]) || "Untitled chat" : "Untitled chat",
    reply: titleLine ? trimmed.slice(titleLine[0].length).trim() : trimmed,
  }
}
