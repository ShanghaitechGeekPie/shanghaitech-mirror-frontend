/// <reference types="vite/client" />
/// <reference types="vite-plugin-svgr/client" />

declare module 'virtual:rendered-markdown' {
  export const helpHtml: Record<string, string>
  export const newsHtml: Record<string, string>
  export const aboutHtml: string
}
