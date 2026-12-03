import "./globals.css"

export const metadata = {
  title: "Fieldnote — AI Chat",
  description: "A general-purpose AI chatbot powered by Gemini.",
}

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>
}
