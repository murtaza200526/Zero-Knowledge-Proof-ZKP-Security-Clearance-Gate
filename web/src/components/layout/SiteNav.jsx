import { useState } from 'react';
import { Link } from 'react-router';
import { Menu, X } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { Button, cx } from '../ui/index.js';

const LINKS = [
  ['How it works', '#how-it-works'],
  ['Privacy', '#privacy'],
  ['Technology', '#technology'],
  ['FAQ', '#faq'],
];

export function SiteNav() {
  const [open, setOpen] = useState(false);

  return (
    <header
      className={cx(
        'sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-300',
        'border-b border-line bg-white',
      )}
    >
      <nav className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-5" aria-label="Main">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map(([label, href]) => (
            <a key={href} href={href} className="px-3 py-2 text-[15px] text-fg-muted transition-colors hover:text-fg">
              {label}
            </a>
          ))}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <Link to="/admin" className="px-3 py-2 text-[15px] font-semibold text-violet-500 hover:text-violet-600">
            Issuer console
          </Link>
          <Button to="/app" size="sm">Verify access</Button>
        </div>
        <button className="rounded-lg p-2 text-fg-muted hover:text-fg md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>
      {open && (
        <div className="border-t border-line px-5 pb-5 pt-2 md:hidden">
          {LINKS.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-2.5 text-[15px] text-fg-muted hover:text-fg">
              {label}
            </a>
          ))}
          <div className="mt-3 flex gap-2">
            <Button to="/app" className="flex-1">Verify access</Button>
            <Button to="/admin" variant="secondary" className="flex-1">Issuer console</Button>
          </div>
        </div>
      )}
    </header>
  );
}
