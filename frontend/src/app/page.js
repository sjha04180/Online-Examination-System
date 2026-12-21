import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { PlatformLanding } from '@/components/home/PlatformLanding';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <PlatformLanding />
      </main>
      <Footer />
    </div>
  );
}
