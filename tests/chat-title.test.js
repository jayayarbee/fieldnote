import assert from "node:assert/strict"
import { test } from "node:test"
import { cleanChatTitle, readNewChatReply } from "../app/chat-title.js"

test("separates the generated title from the Markdown reply", () => {
  assert.deepEqual(readNewChatReply("FIELDNOTE_TITLE:  Solar panel basics\r\n\r\n## How they work"), {
    title: "Solar panel basics",
    reply: "## How they work",
  })
})

test("preserves replies without title metadata and bounds long titles", () => {
  assert.deepEqual(readNewChatReply("## How they work"), { title: "Untitled chat", reply: "## How they work" })
  assert.equal(cleanChatTitle("  My\n custom   title "), "My custom title")
  assert.equal([...cleanChatTitle("✷".repeat(90))].length, 80)
})
