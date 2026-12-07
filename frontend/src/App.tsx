import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { WalletProvider } from './context/WalletContext';
import { HomePage } from './pages/HomePage';
import { LaunchPage } from './pages/LaunchPage';
import { TokenPage } from './pages/TokenPage';
import { TokensPage } from './pages/TokensPage';
import { TreasuryPage } from './pages/TreasuryPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function TokenPageRoute() {
  const { symbol } = useParams<{ symbol: string }>();
  return <TokenPage symbol={symbol ?? ''} />;
}

function AppLayout() {
  return (
    <div className="app-shell">
      <ScrollToTop />
      <Header />
      <main className="container main-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tokens" element={<TokensPage />} />
          <Route path="/token/:symbol" element={<TokenPageRoute />} />
          <Route path="/launch" element={<LaunchPage />} />
          <Route path="/treasury" element={<TreasuryPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <WalletProvider>
        <AppLayout />
      </WalletProvider>
    </BrowserRouter>
  );
}
