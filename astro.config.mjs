import { defineConfig } from 'astro/config'
import icon from 'astro-icon'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://www.josemianton.com',
  output: 'static',

  build: {
    assets: 'assets',
    inlineStylesheets: 'auto',
  },

  // Astro hashes the page's scripts and styles into a CSP <meta>; inline
  // scripts register their own hashes through InlineScript.astro. Everything
  // the page does not use is denied, except same-origin requests: auditing
  // tools such as Lighthouse read /robots.txt and /llms.txt from inside the
  // page, and would report them missing. Markup sets CSS variables through style
  // attributes, so style-src-attr allows them; style-src repeats that for
  // browsers without the -elem/-attr directives (Safari before 15.4), which
  // would otherwise block every attribute. A meta CSP cannot set
  // frame-ancestors, so public/_headers sends it. On the custom domains,
  // Cloudflare Web Analytics injects its beacon from
  // static.cloudflareinsights.com (a versioned path, so the host is allowed);
  // the beacon reports to /cdn-cgi/rum on the same origin.
  security: {
    csp: {
      scriptDirective: {
        resources: ["'self'", 'https://static.cloudflareinsights.com'],
      },
      directives: [
        "default-src 'none'",
        "img-src 'self' https://cdn.josemianton.com",
        "font-src 'self'",
        "connect-src 'self'",
        "worker-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ],
      styleDirective: {
        resources: [
          "'self'",
          "'unsafe-inline'",
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },

  // No Markdown content; this also stops the Shiki-versus-CSP build warning.
  markdown: { syntaxHighlight: false },
  integrations: [
    icon({
      svgoOptions: {
        plugins: [
          {
            name: 'preset-default',
          },
        ],
      },
    }),
    // Keep the sitemap to canonical URLs. Build-time modification dates and
    // unsupported freshness hints would not describe the content accurately.
    sitemap(),
  ],

  vite: {
    plugins: [tailwindcss()],
    build: {
      cssCodeSplit: true,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@astrojs')) {
                return 'astro-vendor'
              }
              return 'vendor'
            }
          },
          assetFileNames: 'assets/[name].[hash][extname]',
          chunkFileNames: 'assets/[name].[hash].js',
          entryFileNames: 'assets/[name].[hash].js',
        },
      },
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,
          drop_debugger: true,
        },
      },
    },
  },
})
