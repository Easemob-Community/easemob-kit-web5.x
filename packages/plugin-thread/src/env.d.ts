// Vue 单文件组件模块声明，供 TypeScript 严格模式识别 .vue 导入。
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const component: DefineComponent<any, any, any>
  export default component
}
