import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { App } from './App';
import { ConfirmProvider } from './components/ui/confirm';
import { openStore } from './data/store';
import './index.css';

const root = createRoot(document.getElementById('root')!);
const Splash = ({ text, retry }: { text: string; retry?: boolean }) => (
  <div className="grid min-h-dvh place-items-center p-6 text-center text-sm text-slate-500">
    <div>
      <p>{text}</p>
      {retry && (
        <button className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => window.location.reload()}>
          Thử lại
        </button>
      )}
    </div>
  </div>
);
root.render(<Splash text="Đang tải dữ liệu…" />);

openStore()
  .then((store) =>
    root.render(
      <StrictMode>
        <ConfirmProvider>
          <App store={store} />
          <Toaster position="top-center" richColors closeButton />
        </ConfirmProvider>
      </StrictMode>,
    ),
  )
  .catch((e) => root.render(<Splash text={e instanceof Error ? e.message : 'Không tải được dữ liệu.'} retry />));
