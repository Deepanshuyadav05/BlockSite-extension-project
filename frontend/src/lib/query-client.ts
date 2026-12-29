import {QueryClient} from "@tanstack/react-query";
import {isAxiosError} from "axios";
// THE cache for the whole app. Created once at module level (not inside a component),
// so it isn't recreated on every render and survives StrictMode's double mount.
// Its own file because main.tsx (to provide it) and client.ts (to clear it) both need it.
export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // For 30 s after fetching, the data counts as "fresh": other components asking
            // for the same key get the cached copy with no new request. After that it's
            // "stale": still shown instantly, but refetched in the background when needed.
            staleTime: 30_000,
            // TanStack retries a failed query 3 times by default. Good for a network hiccup
            // or a 500, pointless for 4xx: a 403 will be a 403 again.
            // (401s never get here: client.ts already refreshes and retries those.)
            retry: (failureCount, error) => {
                if (isAxiosError(error) && error.response && error.response.status < 500) {
                    return false;            // the server answered "no" → don't retry
                }
                return failureCount < 2;      // network error / 5xx → retry up to 2 times
            },
            // On by default, written here so you know it exists: coming back to this tab
            // refetches STALE queries, so a site added from the extension or Postman
            // shows up without a reload.
            refetchOnWindowFocus: true,
        },
    },
});