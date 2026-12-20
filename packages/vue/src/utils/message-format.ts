// 消息富媒体与时间分组格式化工具：对齐 iOS v0.2.2 视觉与交互规范

/** 中文星期映射（Date.getDay() 0=星期日 .. 6=星期六） */
const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const

/** 默认相邻消息时间分组间隔阈值：5 分钟（毫秒） */
export const MESSAGE_TIME_GROUP_THRESHOLD_MS = 5 * 60 * 1000

/** 数字补齐两位，例如 5 -> "05" */
function pad2(value: number): string {
  // 统一转为两位十进制字符串
  return String(value).padStart(2, '0')
}

/** 计算指定时间戳对应本地自然日零点的毫秒数 */
function startOfLocalDay(timestamp: number): number {
  // 构造本地日期对象并清零时分秒毫秒
  const d = new Date(timestamp)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/**
 * 判断当前消息前是否需要展示居中时间分组条。
 * - 第一条消息（prevTimestamp 为空）显示；
 * - 与上一条消息间隔超过 5 分钟显示。
 */
export function shouldShowTimeDivider(
  currentTimestamp: number,
  prevTimestamp?: number,
  thresholdMs: number = MESSAGE_TIME_GROUP_THRESHOLD_MS
): boolean {
  // 无有效时间戳时不展示分组条
  if (!currentTimestamp || Number.isNaN(currentTimestamp)) return false
  // 列表首条消息必展示时间分组条
  if (prevTimestamp === undefined || prevTimestamp === null || Number.isNaN(prevTimestamp)) {
    return true
  }
  // 相邻消息时间差超过阈值（默认 5 分钟）展示分组条
  return Math.abs(currentTimestamp - prevTimestamp) > thresholdMs
}

/**
 * 按微信风格格式化居中时间分组标签：
 * - 今天：HH:mm
 * - 昨天：昨天 HH:mm
 * - 一周内（2~6 天前）：星期X HH:mm
 * - 更早：M月d日 HH:mm
 */
export function formatMessageTimeGroup(timestamp: number, now: number = Date.now()): string {
  // 非法时间戳返回空串兜底
  if (!timestamp || Number.isNaN(timestamp)) return ''
  // 解析目标时间对象并拼接 HH:mm
  const date = new Date(timestamp)
  const hhmm = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  // 按自然日差值判断今天 / 昨天 / 一周内 / 更早
  const dayMs = 24 * 60 * 60 * 1000
  const diffDays = Math.floor((startOfLocalDay(now) - startOfLocalDay(timestamp)) / dayMs)

  // 今天直接显示时分
  if (diffDays === 0) return hhmm
  // 昨天显示“昨天 HH:mm”
  if (diffDays === 1) return `昨天 ${hhmm}`
  // 2~6 天前（一周内）显示“星期X HH:mm”
  if (diffDays >= 2 && diffDays < 7) {
    return `${WEEKDAY_LABELS[date.getDay()]} ${hhmm}`
  }
  // 更早或未来日期显示“M月d日 HH:mm”
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hhmm}`
}

/**
 * 将视频时长（毫秒）格式化为 M:SS，例如 5000 -> "0:05"、83000 -> "1:23"。
 */
export function formatVideoDuration(durationMs?: number): string {
  // 缺失或非正数时兜底返回 0:00
  if (!durationMs || durationMs <= 0 || Number.isNaN(durationMs)) return '0:00'
  // 将毫秒四舍五入为整秒（至少 1 秒）
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000))
  // 拆分分钟与秒
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${pad2(seconds)}`
}

/**
 * 将语音时长（毫秒）格式化为秒数标签，例如 3000 -> 3"。
 */
export function formatVoiceDuration(durationMs?: number): string {
  // 缺失或非正数时至少展示 1"
  if (!durationMs || durationMs <= 0 || Number.isNaN(durationMs)) return '1"'
  // 四舍五入为至少 1 秒
  const seconds = Math.max(1, Math.round(durationMs / 1000))
  return `${seconds}"`
}

/**
 * 根据语音时长（毫秒）计算微信风弹性气泡宽度（像素）：
 * 最短 76px，每秒增加 4px，最长 200px。
 */
export function calcVoiceWidthPx(durationMs?: number): number {
  // 将毫秒换算为至少 1 秒的整数时长
  const seconds = !durationMs || durationMs <= 0 ? 1 : Math.max(1, Math.round(durationMs / 1000))
  // 线性递增并限制在 [76, 200] 区间内
  return Math.min(200, Math.max(76, 72 + seconds * 4))
}

/**
 * 格式化文件大小为 B / KB / M，与 iOS v0.2.2 文件卡片保持一致。
 */
export function formatFileSize(sizeBytes?: number): string {
  // 无有效字节数时返回空串
  if (!sizeBytes || sizeBytes <= 0 || Number.isNaN(sizeBytes)) return ''
  // 小于 1KB 直接展示 B
  if (sizeBytes < 1024) return `${Math.round(sizeBytes)} B`
  // 小于 1MB 展示 KB（保留 1 位小数）
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`
  // 1MB 及以上展示 M（保留 1 位小数）
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} M`
}

/** 文件扩展名图标视觉配置 */
export interface FileBadgeInfo {
  /** 图标上展示的大写扩展名（最多 4 字符） */
  ext: string
  /** 图标主色 */
  color: string
  /** 图标折角浅色背景 */
  foldColor: string
}

/**
 * 根据文件名扩展名返回微信风文档图标配色与标签。
 */
export function getFileBadgeInfo(fileName?: string): FileBadgeInfo {
  // 提取最后一个点之后的扩展名并转小写
  const rawExt = (fileName || '').includes('.')
    ? (fileName || '').split('.').pop()?.trim().toLowerCase() || ''
    : ''
  // 展示在图标上的大写缩写，最长 4 位
  const label = (rawExt || 'FILE').slice(0, 4).toUpperCase()

  // PDF 文档：红色
  if (rawExt === 'pdf') {
    return { ext: label, color: '#E5484D', foldColor: '#F7B4B6' }
  }
  // Word 文档：蓝色
  if (rawExt === 'doc' || rawExt === 'docx') {
    return { ext: label, color: '#2B6DE9', foldColor: '#A9C4F8' }
  }
  // Excel / 表格文档：绿色
  if (rawExt === 'xls' || rawExt === 'xlsx' || rawExt === 'csv') {
    return { ext: label, color: '#1D9B58', foldColor: '#9EDBB8' }
  }
  // PPT 演示文稿：橙色
  if (rawExt === 'ppt' || rawExt === 'pptx') {
    return { ext: label, color: '#E86C25', foldColor: '#F8C19F' }
  }
  // 压缩归档文件：紫色
  if (rawExt === 'zip' || rawExt === 'rar' || rawExt === '7z' || rawExt === 'tar' || rawExt === 'gz') {
    return { ext: label, color: '#7C52D8', foldColor: '#C8B4F2' }
  }
  // 文本与配置文件：灰蓝色
  if (rawExt === 'txt' || rawExt === 'md' || rawExt === 'json' || rawExt === 'log') {
    return { ext: label, color: '#5C6F7E', foldColor: '#BCC8D1' }
  }
  // 其他未知扩展名：默认翡翠绿
  return { ext: label, color: '#0E8A78', foldColor: '#9CD4CB' }
}
