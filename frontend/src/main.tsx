import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// DEMO THEME: delete this line (and src/demo-theme.css) to remove all styling.
import './demo-theme.css'
import { Toaster } from 'sonner'
import {RouterProvider} from "react-router";
import router from "./routes/app-routes.tsx";
import { QueryClientProvider } from '@tanstack/react-query';
import {queryClient} from "./lib/query-client.ts";
import {ReactQueryDevtools} from "@tanstack/react-query-devtools";

createRoot(document.getElementById('root')!).render(
  <StrictMode>
      {/* Makes the cache available to every useQuery below it. It wraps the router,
          so all pages share ONE cache. */}
      <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <Toaster/>
          {/* Floating panel in the bottom corner: shows every query and its data. Dev only. */}
          <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
  </StrictMode>,
)
