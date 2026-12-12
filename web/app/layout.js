import './globals.css';

export const metadata = {
  title: 'SafeVoice — AI identity-scrubbing for anonymous whistleblowing',
  description: 'Anonymous tools protect your name. SafeVoice protects your words.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a className="logo" href="/">Safe<span>Voice</span></a>
          <nav>
            <a href="/#report">Report</a>
            <a href="/track">Track</a>
            <a href="/login">Investigator login</a>
          </nav>
        </header>
        <main className="wrap">{children}</main>
        <footer className="site-footer">
          SafeVoice · Built by Nalla Kavya (B.Tech Computer Science – Cybersecurity, GITAM) ·
          Originals are never stored — only scrubbed reports exist here.
        </footer>
      </body>
    </html>
  );
}
