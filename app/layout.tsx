import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LeetCode Review",
  description: "Local LeetCode review tracker",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link className="site-title" href="/">LeetCode Review</Link>
          <nav aria-label="Main navigation">
            <Link href="/">Home</Link>
            <Link href="/review">FSRS Schedule</Link>
            <Link href="/problems">Solution Tracker</Link>
            <Link href="/analytics">Analytics</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
