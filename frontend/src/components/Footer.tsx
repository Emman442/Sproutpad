import { Link } from 'react-router-dom';
import { LAUNCHPAD_REALM, ONYX_FAUCET_URL, ONYX_GNOWEB_URL } from '../lib/gno';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-left">
          <Link to="/" className="brand-link" style={{ fontSize: '1rem' }}>
            {/* <span className="brand-glyph" aria-hidden="true"> */}
            <img src="/sprout.png" alt="" width={24} height={24} />
            {/* </span> */}
            <span>Sproutpad</span>
          </Link>

          <nav className="footer-links" aria-label="External resources">
            <a href={ONYX_FAUCET_URL} target="_blank" rel="noreferrer">
              Onyx faucet
            </a>
            <a href={ONYX_GNOWEB_URL} target="_blank" rel="noreferrer">
              Onyx gnoweb
            </a>
          </nav>
        </div>

        <div className="footer-right">
          <span className="mono">{LAUNCHPAD_REALM}</span>
        </div>
      </div>
    </footer>
  );
}
