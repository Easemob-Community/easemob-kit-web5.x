// @emkit/vue 主题 Token：对齐 design/uikit-design.html 翡翠绿视觉体系，支持亮暗双主题与运行时覆盖。

/** 亮色主题默认 CSS 变量 */
export const LIGHT_THEME_TOKENS: Record<string, string> = {
  '--emk-bg': '#F2F5F4',
  '--emk-surface': '#FFFFFF',
  '--emk-ink': '#16201E',
  '--emk-muted': '#7E8C88',
  '--emk-line': '#E4E9E7',
  '--emk-brand': '#0E8A78',
  '--emk-brand-soft': '#D9ECE8',
  '--emk-soft': '#EDF3F1',
  '--emk-danger': '#E5484D',
  '--emk-amber': '#C97A16',
  '--emk-indigo': '#4A5BB5',
  '--emk-rose': '#C2486A',
  '--emk-bubble-self': '#0E8A78',
  '--emk-bubble-self-ink': '#FFFFFF',
  '--emk-bubble-peer': '#FFFFFF',
  '--emk-bubble-peer-ink': '#16201E',
  '--emk-radius-sm': '6px',
  '--emk-radius-md': '12px',
  '--emk-radius-lg': '16px',
}

/** 暗色主题默认 CSS 变量 */
export const DARK_THEME_TOKENS: Record<string, string> = {
  '--emk-bg': '#0E1413',
  '--emk-surface': '#151C1A',
  '--emk-ink': '#E9EFEC',
  '--emk-muted': '#93A19D',
  '--emk-line': '#26322F',
  '--emk-brand': '#3CC5AE',
  '--emk-brand-soft': '#16322D',
  '--emk-soft': '#1C2623',
  '--emk-danger': '#FF6B6F',
  '--emk-amber': '#E39A38',
  '--emk-indigo': '#7385DF',
  '--emk-rose': '#DF6A8A',
  '--emk-bubble-self': '#185A4F',
  '--emk-bubble-self-ink': '#E9EFEC',
  '--emk-bubble-peer': '#1C2623',
  '--emk-bubble-peer-ink': '#E9EFEC',
  '--emk-radius-sm': '6px',
  '--emk-radius-md': '12px',
  '--emk-radius-lg': '16px',
}

/** 将主题变量合并为可直接绑定到根容器 `:style` 的样式对象 */
export function buildThemeStyle(
  mode: 'light' | 'dark' = 'light',
  overrides: Record<string, string> = {}
): Record<string, string> {
  const base = mode === 'dark' ? DARK_THEME_TOKENS : LIGHT_THEME_TOKENS
  return { ...base, ...overrides }
}
