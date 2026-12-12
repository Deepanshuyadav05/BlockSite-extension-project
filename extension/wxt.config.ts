import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'BlockSite',
    description: 'Block distracting websites',
    key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA4X/scmsxhE3xDCcymdAs7a8qZIEcgSQyv+rTvqmb/al94LRiQ8KJVutEHcEZuDKURf5jGzr+zD+R5ARGd5C8/K3RlTFU2qJNQU7cKe2RWaN5u69NY19/qaAvzWhl7lybACvIK3nyshAgj/QAXHuKm1MqJZxcPo4Z2QCbJ1CpJIwcAoDH24luyPNNtyhdxNfmn6yqLfMOK+KJgg08MRCQlOYX1+we5dtz+DNgzMAmIw+Ej44MLmvJffHb80jjGFWZYDmsuOhy/Qk8f9OzeljVfVP2yWdEluCBJoORspxw5xhCXWMg8ULD28iDFhuUHIacgD78vIMovqY31dxz4WbVDwIDAQAB',
  },
});
