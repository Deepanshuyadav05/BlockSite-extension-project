// defineConfig: gives autocomplete and type-checking for Vitest's config options.
// It comes from 'vitest/config' (not 'vite') so it also knows about test-only options.
import { defineConfig } from 'vitest/config';

// WXT's plugin for Vitest: sets up the @/ shortcut, the fake browser APIs
// and auto-imports, so tests see the same environment as the extension.
import { WxtVitest } from 'wxt/testing/vitest-plugin';

// Vitest reads this default export when you run `npm test`.
export default defineConfig({
    // Plugins to add to Vite while testing. WxtVitest() is called with () because
    // it's a function that builds the plugin object.
    plugins: [WxtVitest()],
});