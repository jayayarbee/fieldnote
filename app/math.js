// Normalize Markdown-escaped braced subscripts inside parsed math only.
export function normalizeMath() {
  return (tree, file) => {
    const source = String(file.value)

    function visit(node) {
      if (node.type === "paragraph" && node.children.length === 1) {
        const formula = node.children[0]
        if (formula.type === "inlineMath" && source.startsWith("$$", formula.position?.start.offset)) {
          node.type = "math"
          node.value = formula.value
          node.data = { hName: "pre", hChildren: [{
            type: "element",
            tagName: "code",
            properties: { className: ["language-math", "math-display"] },
            children: [{ type: "text", value: node.value }],
          }] }
          delete node.children
        }
      }

      if (node.type === "math" || node.type === "inlineMath") {
        node.value = node.value.replace(/\\_(?=\{)/g, "_")
        const rendered = node.data?.hChildren?.[0]
        if (rendered?.type === "text") rendered.value = node.value
        if (rendered?.type === "element") rendered.children[0].value = node.value
      }
      node.children?.forEach(visit)
    }

    visit(tree)
  }
}
