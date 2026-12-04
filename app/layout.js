import "katex/dist/katex.min.css"
import "./globals.css"

export const metadata = {
  title: "Fieldnote — Private chatbot",
  description: "An owner-only chatbot with saved conversations and a choice of AI models.",
}

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>
}
