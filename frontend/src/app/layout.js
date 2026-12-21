import './globals.css';
import { ThemeProvider } from '@/components/common/ThemeProvider';

export const metadata = {
  title: 'Online Examination System | Creare Mind',
  description:
    'Enterprise Online Examination System for Creare Mind (TEAM-41479, CM-PROJ-021)',
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('oes_theme');
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
