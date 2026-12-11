
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import MarkdownIt from 'markdown-it'
import MarkdownItPrism from 'markdown-it-prism'
import { alert } from '@mdit/plugin-alert'
import 'prismjs/components/prism-bash.js'
import viteReact from '@vitejs/plugin-react'
import { ViteMinifyPlugin } from 'vite-plugin-minify'

const createMarkdownParser = (html = false) => {
  const parser = new MarkdownIt({ html })
  parser.use(MarkdownItPrism)
  parser.use(alert)
  return parser
}

const stripFrontmatter = (source: string) =>
  source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')

const renderMarkdownDirectory = (directory: string, stripMeta = false) => {
  const parser = createMarkdownParser()
  return Object.fromEntries(
    readdirSync(resolve(__dirname, directory))
      .filter((file) => file.endsWith('.md'))
      .map((file) => {
        const source = readFileSync(resolve(__dirname, directory, file), 'utf8')
        return [
          file.slice(0, -3),
          parser.render(stripMeta ? stripFrontmatter(source) : source)
        ]
      })
  )
}

const renderedMarkdownPlugin = (): Plugin => {
  const virtualId = 'virtual:rendered-markdown'
  const resolvedId = `\0${virtualId}`

  return {
    name: 'rendered-markdown',
    resolveId(id) {
      if (id === virtualId) return resolvedId
      return null
    },
    load(id) {
      if (id !== resolvedId) return null

      const helpHtml = renderMarkdownDirectory('src/contents/help')
      const newsHtml = renderMarkdownDirectory('src/contents/news', true)
      const aboutHtml = createMarkdownParser(true)
        .render(readFileSync(resolve(__dirname, 'src/contents/about.md'), 'utf8'))

      return [
        `export const helpHtml = ${JSON.stringify(helpHtml)}`,
        `export const newsHtml = ${JSON.stringify(newsHtml)}`,
        `export const aboutHtml = ${JSON.stringify(aboutHtml)}`
      ].join('\n')
    },
    handleHotUpdate({ file, server }) {
      const normalizedFile = file.replaceAll('\\', '/')
      if (!normalizedFile.endsWith('.md') || !normalizedFile.includes('/src/contents/')) return
      const module = server.moduleGraph.getModuleById(resolvedId)
      if (module) server.moduleGraph.invalidateModule(module)
      server.ws.send({ type: 'full-reload' })
    }
  }
}

const inlineHtmlAssetsPlugin = (): Plugin => ({
  name: 'inline-html-assets',
  apply: 'build',
  closeBundle() {
    const distDirectory = resolve(__dirname, 'dist')
    const htmlPath = resolve(distDirectory, 'index.html')
    let html = readFileSync(htmlPath, 'utf8')
    const inlinedFiles: string[] = []

    html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '')
    html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) => {
      const href = /href="([^"]+)"/.exec(tag)?.[1]
      if (!href || /^(?:[\w+.-]+:|\/\/)/.test(href)) return tag
      const file = resolve(distDirectory, href.replace(/^\//, ''))
      inlinedFiles.push(file)
      return `<style>${readFileSync(file, 'utf8').replace(/<\/style/gi, '<\\/style')}</style>`
    })
    html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src: string) => {
      const file = resolve(distDirectory, src.replace(/^\//, ''))
      inlinedFiles.push(file)
      return `<script type="module">${readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`
    })

    writeFileSync(htmlPath, html)

    for (const file of inlinedFiles) rmSync(file, { force: true })
    for (const directory of ['js', 'css']) {
      const target = resolve(distDirectory, directory)
      if (existsSync(target) && readdirSync(target).length === 0) rmSync(target, { recursive: true })
    }
  }
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    clearScreen: false,
    envPrefix: 'MIRROR_',
    json: { stringify: false },
    resolve: {
      alias: {
        '@': resolve(__dirname, './src')
      }
    },
    plugins: [
      renderedMarkdownPlugin(),
      viteReact(),
      ViteMinifyPlugin(),
      inlineHtmlAssetsPlugin()
    ],
    server: {
      proxy: {
        '/api': {
          target: `https://${env.MIRROR_DOMAIN}`,
          changeOrigin: true,
          // rewrite: (path) => path.replace(/^\/api/, '')
        },
      }
    },
    build: {
      minify: 'terser',
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
          chunkFileNames: 'js/[name]-[hash].js',
          entryFileNames: 'js/[name]-[hash].js',
          assetFileNames: '[ext]/[name]-[hash].[ext]'
        }
      }
    },
  }
})
