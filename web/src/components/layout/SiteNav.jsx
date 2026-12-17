import { useEffect, useState } from 'react';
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
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cx(
        'sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-300',
        scrolled || open ? 'border-b border-white/[0.06] bg-ink-900/80 backdrop-blur-xl' : 'border-b border-transparent',
      )}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Main">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map(([label, href]) => (
            <a key={href} href={href} className="rounded-lg px-3 py-2 text-[13.5px] text-fg-muted transition-colors hover:text-fg">
              {label}
            </a>
          ))}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <Link to="/admin" className="rounded-lg px-3 py-2 text-[13.5px] text-fg-muted transition-colors hover:text-fg">
            Issuer console
          </Link>
          <Button to="/app" size="sm">Verify access</Button>
        </div>
        <button className="rounded-lg p-2 text-fg-muted hover:text-fg md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>
      {open && (
        <div className="border-t border-white/[0.06] px-5 pb-5 pt-2 md:hidden">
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
