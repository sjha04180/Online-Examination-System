import './globals.css';

export const metadata = {
  title: 'Online Examination System | Creare Mind',
  description:
    'Full-stack Online Examination System foundation for Creare Mind (TEAM-41479, CM-PROJ-021)',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
