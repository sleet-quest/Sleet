import { AppFrame } from '../../components/app/AppFrame';

// One screen that does not scroll, so there is no footer under it.
export default function AppLayout({ children }) {
  return <AppFrame footer={false}>{children}</AppFrame>;
}
