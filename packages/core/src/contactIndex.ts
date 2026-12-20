// 中文拼音首字母与通讯录分组工具：零第三方依赖，基于 Intl / localeCompare('zh-CN') 实现 A-Z / # 索引与分组。

/** 通讯录右侧字母索引栏完整序列（A-Z 加末尾兜底 #） */
export const CONTACT_INDEX_LETTERS: readonly string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
]

/**
 * GB2312 23 个标准汉语拼音声母分界字表（中文拼音无 I / U / V 声母）。
 * 注：在 ICU zh-CN 拼音排序中同音字会继续按笔画排序，因此对少量同音更靠前的常用字
 * （如「八」早于「芭」、「七」早于「期」、「他」早于「塌」、「夕」早于「昔」、「丫」早于「压」）
 * 做了起始字校准，以确保常用简体汉字全部精准归入对应声母。
 */
const PINYIN_INITIAL_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'], // A 声母起点（覆盖阿/啊/安/艾等）
  ['B', '八'], // B 声母起点（覆盖八/芭/白/包等）
  ['C', '擦'], // C 声母起点（覆盖擦/陈/蔡/曹等）
  ['D', '搭'], // D 声母起点（覆盖搭/杜/邓/丁等）
  ['E', '蛾'], // E 声母起点（覆盖蛾/鄂/恩等）
  ['F', '发'], // F 声母起点（覆盖发/方/冯/范等）
  ['G', '噶'], // G 声母起点（覆盖噶/高/郭/顾等）
  ['H', '哈'], // H 声母起点（覆盖哈/韩/黄/何等）
  ['J', '击'], // J 声母起点（覆盖击/机/金/江等）
  ['K', '喀'], // K 声母起点（覆盖喀/孔/康/柯等）
  ['L', '垃'], // L 声母起点（覆盖垃/林/李/刘等）
  ['M', '妈'], // M 声母起点（覆盖妈/马/毛/孟等）
  ['N', '拿'], // N 声母起点（覆盖拿/宁/牛/倪等）
  ['O', '哦'], // O 声母起点（覆盖哦/欧等）
  ['P', '啪'], // P 声母起点（覆盖啪/潘/彭/庞等）
  ['Q', '七'], // Q 声母起点（覆盖七/期/钱/秦等）
  ['R', '然'], // R 声母起点（覆盖然/任/阮/饶等）
  ['S', '撒'], // S 声母起点（覆盖撒/苏/孙/宋等）
  ['T', '他'], // T 声母起点（覆盖他/塌/唐/田等）
  ['W', '挖'], // W 声母起点（覆盖挖/王/吴/魏等）
  ['X', '夕'], // X 声母起点（覆盖夕/昔/西/徐等）
  ['Y', '丫'], // Y 声母起点（覆盖丫/压/杨/于等）
  ['Z', '匝'], // Z 声母起点（覆盖匝/张/赵/周等）
]

/** 匹配 ASCII 英文字母的正则 */
const ASCII_LETTER_RE = /^[A-Za-z]$/

/** 匹配常用 CJK 统一表意汉字区间（U+4E00 - U+9FFF）的正则 */
const CJK_CHAR_RE = /^[\u4e00-\u9fff]$/

/** 通讯录字母分组数据结构 */
export interface ContactLetterGroup<T> {
  /** 分组索引字母（A-Z 或 #） */
  letter: string
  /** 该分组内已按显示名排序的联系人列表 */
  items: T[]
}

/**
 * 提取联系人显示名的通讯录索引首字母：
 * - 英文字母取大写 A-Z；
 * - 简体汉字通过 zh-CN localeCompare 匹配 23 声母分界字；
 * - 空串、数字、标点、Emoji 或其他非中英字符归入 '#'。
 */
export function getContactIndexLetter(displayName: string): string {
  // 去除前后空白字符，避免空格影响首字符判定
  const trimmed = (displayName ?? '').trim()
  // 空字符串直接归入 '#' 分组
  if (!trimmed) return '#'
  // 按 Unicode 码点安全取首个字符，防止代理对（如 Emoji）被截断
  const firstChar = Array.from(trimmed)[0] ?? ''
  // 若首字符为英文字母，直接转为大写返回
  if (ASCII_LETTER_RE.test(firstChar)) {
    return firstChar.toUpperCase()
  }
  // 若首字符为常用汉字，从 Z 向 A 倒序查找所属拼音声母区间
  if (CJK_CHAR_RE.test(firstChar)) {
    for (let i = PINYIN_INITIAL_BOUNDARIES.length - 1; i >= 0; i--) {
      const [letter, boundary] = PINYIN_INITIAL_BOUNDARIES[i]
      // 当首字在 zh-CN 拼音序中大于等于该声母起点字时，即命中该声母
      if (firstChar.localeCompare(boundary, 'zh-CN') >= 0) {
        return letter
      }
    }
  }
  // 数字、符号及未命中汉字统一归入 '#' 分组
  return '#'
}

/**
 * 将联系人列表按 A-Z / # 分组并排序：
 * - 组内按显示名 zh-CN 拼音/字典序升序排列；
 * - 组间按 A-Z 升序排列，'#' 固定位于末尾；
 * - 不返回空分组。
 */
export function groupContactsByLetter<T>(
  contacts: readonly T[],
  getDisplayName: (item: T) => string
): ContactLetterGroup<T>[] {
  // 使用 Map 按字母桶聚合联系人
  const bucketMap = new Map<string, T[]>()
  // 复制后按显示名 zh-CN 序预排序，保证每个分组内顺序稳定有序
  const sorted = [...contacts].sort((a, b) =>
    (getDisplayName(a) ?? '').localeCompare(getDisplayName(b) ?? '', 'zh-CN')
  )
  // 遍历排序后的联系人并归入对应字母桶
  for (const item of sorted) {
    // 计算当前联系人的索引首字母
    const letter = getContactIndexLetter(getDisplayName(item))
    // 取出或初始化该字母对应的数组桶
    const list = bucketMap.get(letter) ?? []
    // 将联系人追加到桶内
    list.push(item)
    // 写回桶映射表
    bucketMap.set(letter, list)
  }
  // 将桶映射表转换为有序分组数组，A-Z 在前、'#' 固定在末尾
  return Array.from(bucketMap.entries())
    .sort(([a], [b]) => {
      // '#' 始终排在最后
      if (a === '#') return 1
      if (b === '#') return -1
      // 其余 A-Z 按标准 ASCII 字母序排列
      return a.localeCompare(b, 'en')
    })
    .map(([letter, items]) => ({ letter, items }))
}
