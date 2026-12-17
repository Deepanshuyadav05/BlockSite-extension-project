import { defineConfig } from 'wxt';
// Tailwind's Vite plugin: scans your files for class names and generates only the CSS you use.
import tailwindcss from '@tailwindcss/vite';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // WXT builds with Vite, and this is how you add Vite plugins.
  // It's a function (not a plain object) because WXT calls it separately for each build target.
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'BlockSite',
    description: 'Block distracting websites',
    key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA4X/scmsxhE3xDCcymdAs7a8qZIEcgSQyv+rTvqmb/al94LRiQ8KJVutEHcEZuDKURf5jGzr+zD+R5ARGd5C8/K3RlTFU2qJNQU7cKe2RWaN5u69NY19/qaAvzWhl7lybACvIK3nyshAgj/QAXHuKm1MqJZxcPo4Z2QCbJ1CpJIwcAoDH24luyPNNtyhdxNfmn6yqLfMOK+KJgg08MRCQlOYX1+we5dtz+DNgzMAmIw+Ej44MLmvJffHb80jjGFWZYDmsuOhy/Qk8f9OzeljVfVP2yWdEluCBJoORspxw5xhCXWMg8ULD28iDFhuUHIacgD78vIMovqY31dxz4WbVDwIDAQAB',
    // What the extension is allowed to do:
    //   declarativeNetRequest: create blocking/redirect rules
    //   storage:               save the blocklist (chrome.storage.local)
    //   webNavigation:         be told when a page changes its URL without reloading (Shorts
    permissions: ['declarativeNetRequest', 'storage', 'webNavigation'],
    // Which sites the extension can act on. A REDIRECT rule needs access to the site being
    // redirected, and the user can block any site, so we need all of them.
    // This also lets us read tab URLs, so we don't need the "tabs" permission.
    host_permissions: ['<all_urls>'],
    // Web pages can't load extension files by default. A redirect from youtube.com to
    // blocked.html counts as the site loading our file, so we must allow it explicitly.
    // Only blocked.html is exposed; every other extension file stays private.
    web_accessible_resources: [
      {
        resources: ['blocked.html'],  // the file pages may load
        matches: ['<all_urls>'],      // which sites may load it: any, since any site can be blocked
      },
    ],
  },
});
