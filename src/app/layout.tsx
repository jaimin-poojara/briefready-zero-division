import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BriefReady — Project Brief & Ambiguity Checker | Team ZeroDivision',
  description:
    'Turn messy client messages into verified, editable project briefs, deliverables checklists, and prioritized clarification questions without guessing missing details.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#F6F5EF] text-[#252923] antialiased transition-colors duration-200 dark:bg-[#111613] dark:text-[#F3F2EC]">
        {children}
      </body>
    </html>
  );
}
