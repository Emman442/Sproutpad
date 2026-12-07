import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useWallet } from '../context/WalletContext';
import { formatUgnot, shortenAddress } from '../lib/format';
import { ADENA_INSTALL_URL } from '../lib/gno';

export function Header() {
  const { pathname } = useLocation();
  const { installed, account, connecting, error, isTreasury, connect, disconnect } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const isTokensActive = pathname === '/tokens' || pathname.startsWith('/token/');
  const isLaunchActive = pathname === '/launch';
  const isTreasuryActive = pathname === '/treasury';

  const renderWalletAction = (fullWidth = false) => {
    if (!installed) {
      return (
        <a
          href={ADENA_INSTALL_URL}
          target="_blank"
          rel="noreferrer"
          className={`btn btn-secondary btn-sm ${fullWidth ? 'btn-full' : ''}`}
        >
          Install Adena
        </a>
      );
    }

    if (account) {
      return (
        <div className="wallet-chip">
          <span className="mono wallet-balance">{formatUgnot(account.ugnotBalance)}</span>
          <span className="mono wallet-addr" title={account.address}>
            {shortenAddress(account.address)}
          </span>
          <button
            type="button"
            className="wallet-disconnect"
            onClick={disconnect}
            aria-label="Disconnect wallet"
          >
            Disconnect
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        className={`btn btn-secondary btn-sm ${fullWidth ? 'btn-full' : ''}`}
        onClick={connect}
        disabled={connecting}
        title={error || undefined}
      >
        {connecting ? 'Connecting...' : 'Connect wallet'}
      </button>
    );
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand-link">
          <span className="brand-glyph" aria-hidden="true">
            ✷
          </span>
          <span>Sproutpad</span>
        </Link>

        <nav className="header-nav" aria-label="Primary">
          <Link to="/tokens" className={`nav-link ${isTokensActive ? 'is-active' : ''}`}>
            Tokens
          </Link>
          <Link to="/launch" className={`nav-link ${isLaunchActive ? 'is-active' : ''}`}>
            Launch
          </Link>
          {isTreasury && (
            <Link to="/treasury" className={`nav-link ${isTreasuryActive ? 'is-active' : ''}`}>
              Treasury
            </Link>
          )}
        </nav>

        <div className="header-actions">{renderWalletAction()}</div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-menu"
          onClick={() => setMenuOpen(true)}
        >
          Menu
        </button>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav-menu"
          className="mobile-menu-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <div className="mobile-menu-top">
            <Link to="/" className="brand-link" onClick={() => setMenuOpen(false)}>
              <span className="brand-glyph" aria-hidden="true">
                ✷
              </span>
              <span>Sproutpad</span>
            </Link>
            <button
              type="button"
              className="mobile-menu-btn"
              style={{ display: 'inline-flex' }}
              onClick={() => setMenuOpen(false)}
            >
              Close
            </button>
          </div>

          <ul className="mobile-menu-list">
            <li className="mobile-menu-item">
              <Link
                to="/"
                className={`mobile-menu-link ${pathname === '/' ? 'is-active' : ''}`}
              >
                <span>Home</span>
                <span aria-hidden="true">✧</span>
              </Link>
            </li>
            <li className="mobile-menu-item">
              <Link
                to="/tokens"
                className={`mobile-menu-link ${isTokensActive ? 'is-active' : ''}`}
              >
                <span>Tokens</span>
                <span aria-hidden="true">✧</span>
              </Link>
            </li>
            <li className="mobile-menu-item">
              <Link
                to="/launch"
                className={`mobile-menu-link ${isLaunchActive ? 'is-active' : ''}`}
              >
                <span>Launch</span>
                <span aria-hidden="true">✷</span>
              </Link>
            </li>
            {isTreasury && (
              <li className="mobile-menu-item">
                <Link
                  to="/treasury"
                  className={`mobile-menu-link ${isTreasuryActive ? 'is-active' : ''}`}
                >
                  <span>Treasury</span>
                  <span aria-hidden="true">✧</span>
                </Link>
              </li>
            )}
          </ul>

          <div className="mobile-menu-wallet">
            {renderWalletAction(true)}
            {error && <p className="field-error">{error}</p>}
          </div>
        </div>
      )}
    </header>
  );
}
