/// <reference types="vite/client" />

/**
 * Vue SFC 模块声明
 * - Vite 8 client.d.ts 不再内置 *.vue
 * - 使用 import() 类型写法，避免 ambient 块内 import 语句兼容问题
 */
declare module '*.vue' {
  const component: import('vue').DefineComponent<
    Record<string, unknown>,
    Record<string, unknown>,
    unknown
  >
  export default component
}

export {}