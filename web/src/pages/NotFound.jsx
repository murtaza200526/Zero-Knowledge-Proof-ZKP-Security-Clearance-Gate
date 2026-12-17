import { Compass } from 'lucide-react';
import { Logo } from '../components/brand/Logo.jsx';
import { Button } from '../components/ui/index.js';

export function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-grid px-5">
      <div className="panel max-w-md p-10 text-center">
        <div className="flex justify-center"><Logo /></div>
        <Compass className="mx-auto mt-8 size-8 text-violet-400" strokeWidth={1.5} />
        <h1 className="mt-4 text-2xl font-semibold">This page isn’t behind any gate</h1>
        <p className="mt-2 text-[14.5px] text-fg-muted">The address doesn’t match a page in Clearance Gate.</p>
        <div className="mt-7 flex justify-center gap-2">
          <Button to="/">Go home</Button>
          <Button to="/app" variant="secondary">Open the app</Button>
        </div>
      </div>
    </div>
  );
}
