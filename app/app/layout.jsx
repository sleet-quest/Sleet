import Bar from '../../components/app/Bar';
import Footer from '../../components/scenes/Footer';
import { WriterProvider } from '../../components/app/Writer';

export default function AppLayout({ children }) {
  return (
    <WriterProvider>
      <Bar />
      {children}
      <Footer />
    </WriterProvider>
  );
}
