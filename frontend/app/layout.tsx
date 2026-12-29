import "./globals.css";
export const metadata = { title: "BriefReady", description: "Quote-verified scope from client messages" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" style={{ colorScheme: "only light" }}><body>{children}</body></html>;
}
