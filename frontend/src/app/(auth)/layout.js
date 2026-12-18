import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-4">
          {children}
          <p className="text-center text-xs text-slate-500">
            <Link href="/" className="hover:text-slate-800">
              ← Return to Home
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
