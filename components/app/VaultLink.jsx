'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import s from './app.module.css';

const PATIENCE = 10_000;

/** A link to a vault. It says at once that the vault is opening, and says so when the site is slow to answer. */
export default function VaultLink({ href, opening = 'Opening', children, ...rest }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!pending) return undefined;
    const id = setTimeout(() => setLate(true), PATIENCE);
    return () => { clearTimeout(id); setLate(false); };
  }, [pending]);
  return (
    <>
      <Link href={href} aria-busy={pending} {...rest} onNavigate={(e) => { e.preventDefault(); start(() => router.push(href)); }}>
        {pending ? opening : children}
      </Link>
      <span role="status" className={late ? s.late : undefined}>
        {late && <>The site has not answered for 10 seconds. The vault itself is on the chain and is not affected. <a href={href}>Load the page again</a></>}
      </span>
    </>
  );
}
