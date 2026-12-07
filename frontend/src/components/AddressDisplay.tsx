import { useState } from 'react';
import { shortenAddress } from '../lib/format';

interface AddressDisplayProps {
  address: string;
  showCopy?: boolean;
}

export function AddressDisplay({ address, showCopy = false }: AddressDisplayProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <span className="addr-wrap">
      <span className="mono" title={address}>
        {shortenAddress(address)}
      </span>
      {showCopy && (
        <button
          type="button"
          className={`copy-btn ${copied ? 'is-copied' : ''}`}
          onClick={handleCopy}
          aria-label={`Copy address ${address}`}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      )}
    </span>
  );
}
