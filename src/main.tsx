import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import './styles.css';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import type { Category } from './data/tools';

// Route-level code splitting via the router's `lazy`: the page module loads
// *before* the route renders, so there's no spinner-to-content layout shift.
// Image/video engines load only inside tool pages, FFmpeg only when a job starts.
const page = (load: () => Promise<{ default: React.ComponentType }>) => () => load().then((m) => ({ Component: m.default }));
const category = (c: Category) => () => import('./pages/CategoryPage').then((m) => ({ Component: () => <m.default category={c} /> }));

const routes: RouteObject[] = [
  {
    element: <Layout />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <Home /> },
      { path: '/image-tools', lazy: category('image') },
      { path: '/video-tools', lazy: category('video') },
      { path: '/audio-tools', lazy: category('audio') },
      { path: '/tools', lazy: page(() => import('./pages/AllTools')) },
      { path: '/tools/:slug', lazy: page(() => import('./pages/ToolPage')) },
      { path: '/about', lazy: page(() => import('./pages/About')) },
      { path: '/privacy', lazy: page(() => import('./pages/Privacy')) },
      { path: '/terms', lazy: page(() => import('./pages/Terms')) },
      { path: '/contact', lazy: page(() => import('./pages/Contact')) },
      { path: '/history', lazy: page(() => import('./pages/History')) },
      { path: '*', lazy: page(() => import('./pages/NotFound')) },
    ],
  },
];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' })} />
  </StrictMode>,
);
