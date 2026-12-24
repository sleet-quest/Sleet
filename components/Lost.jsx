'use client';
import LateWallet from './LateWallet';
import app from './app/app.module.css';
import Footer from './scenes/Footer';
import SiteHeader from './SiteHeader';

/** The page for a wrong address or a fault: what happened, and where to go from here. */
export default function Lost({ title, children }) {
  return (
    <>
      <SiteHeader Wallet={LateWallet} />
      <main className={app.main}>
        <section className={app.section}>
          <h1 className={app.title}>{title}</h1>
          <div className={app.gate}>{children}</div>
        </section>
      </main>
      <Footer />
    </>
  );
}
