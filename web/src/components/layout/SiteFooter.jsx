import { Link } from 'react-router';
import { Logo } from '../brand/Logo.jsx';

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[13.5px] leading-relaxed text-fg-muted">
            Zero-knowledge access control. Prove you are cleared without saying who you are.
          </p>
        </div>
        <FooterCol title="Product" links={[['Verify access', '/app'], ['Credentials', '/app/credentials'], ['Operations Archive', '/app/archive'], ['Issuer console', '/admin']]} />
        <FooterCol title="Learn" links={[['How it works', '/#how-it-works'], ['Privacy model', '/#privacy'], ['Technology', '/#technology'], ['FAQ', '/#faq']]} />
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-fg-subtle">Project</p>
          <p className="mt-4 text-[13.5px] leading-relaxed text-fg-muted">
            University semester project in application, web and API security. Not audited for production use.
          </p>
        </div>
      </div>
      <div className="border-t border-white/[0.05]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-[12.5px] text-fg-subtle">
          <p>© {new Date().getFullYear()} Clearance Gate</p>
          <p className="font-mono">circom · groth16 · solidity · bn254</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }) {
  return (
    <div>
      <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-fg-subtle">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map(([label, to]) => (
          <li key={label}>
            <Link to={to} className="text-[13.5px] text-fg-muted transition-colors hover:text-fg">{label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
