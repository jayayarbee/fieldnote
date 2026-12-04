import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import rehypeKatex from "rehype-katex"
import { normalizeMath } from "./math.js"

export const markdownOptions = {
  remarkPlugins: [remarkGfm, remarkMath, normalizeMath],
  rehypePlugins: [rehypeKatex],
  skipHtml: true,
}
