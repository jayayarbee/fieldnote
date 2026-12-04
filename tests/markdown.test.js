import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import Markdown from "react-markdown"
import { markdownOptions } from "../app/markdown-options.js"

const render = (text) => renderToStaticMarkup(createElement(Markdown, markdownOptions, text))

test("renders inline math and one-line and multiline display equations", () => {
  const html = render([
    String.raw`$$ \zeta(s) = \sum\_{n=1}^{\infty} \frac{1}{n^s} $$`,
    String.raw`For $s > 1$, this converges.`,
    "$$\nE = mc^2\n$$",
  ].join("\n\n"))
  assert.equal((html.match(/class="katex-display"/g) ?? []).length, 2)
  assert.equal((html.match(/class="katex"/g) ?? []).length, 3)
  assert.match(html, /<munderover>/)
  assert.doesNotMatch(html, /katex-error/)
})

test("preserves ordinary Markdown and leaves code literal", () => {
  const html = render([
    "## Example",
    "| Name | Value |\n| --- | --- |\n| Pi | 3.14 |",
    "- **First**\n- Second",
    "```js\nconst formula = '$x^2$';\n```",
    "<script>blocked()</script>",
  ].join("\n\n"))
  for (const tag of ["h2", "table", "ul", "strong", "pre"]) assert.match(html, new RegExp(`<${tag}[ >]`))
  assert.match(html, /\$x\^2\$/)
  assert.doesNotMatch(html, /katex|<script|blocked\(\)/)
})
