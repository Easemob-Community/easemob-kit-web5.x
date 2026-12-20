// 通讯录中文拼音首字母与 A-Z / # 分组工具单元测试
import { describe, expect, it } from 'vitest'
import {
  CONTACT_INDEX_LETTERS,
  getContactIndexLetter,
  groupContactsByLetter,
} from '../contactIndex'

describe('contactIndex 拼音首字母提取与分组', () => {
  it('导出完整的 27 位 A-Z + # 索引字母序列', () => {
    // 校验索引列表长度与首尾字符
    expect(CONTACT_INDEX_LETTERS).toHaveLength(27)
    expect(CONTACT_INDEX_LETTERS[0]).toBe('A')
    expect(CONTACT_INDEX_LETTERS[25]).toBe('Z')
    expect(CONTACT_INDEX_LETTERS[26]).toBe('#')
  })

  it('精准提取常用简体中文姓氏与名字的拼音首字母', () => {
    // 覆盖需求明确列举的中文样例与常见边界字
    const cases: Array<[string, string]> = [
      ['阿花', 'A'],
      ['安琪', 'A'],
      ['八戒', 'B'],
      ['芭比', 'B'],
      ['陈小明', 'C'],
      ['杜杰', 'D'],
      ['蛾子', 'E'],
      ['方舟', 'F'],
      ['高飞', 'G'],
      ['韩梅梅', 'H'],
      ['击剑', 'J'],
      ['孔明', 'K'],
      ['林知夏', 'L'],
      ['马云', 'M'],
      ['宁静', 'N'],
      ['欧阳', 'O'],
      ['潘玮柏', 'P'],
      ['七哥', 'Q'],
      ['钱学森', 'Q'],
      ['任贤齐', 'R'],
      ['苏婉清', 'S'],
      ['他山', 'T'],
      ['王芳', 'W'],
      ['西门', 'X'],
      ['杨幂', 'Y'],
      ['张伟', 'Z'],
      ['赵敏', 'Z'],
    ]
    for (const [name, expected] of cases) {
      // 逐一验证每个中文显示名的首字母映射
      expect(getContactIndexLetter(name)).toBe(expected)
    }
  })

  it('英文字母统一转为大写 A-Z，并忽略前导空白', () => {
    // 验证大小写英文与前后空白字符处理
    expect(getContactIndexLetter('alice')).toBe('A')
    expect(getContactIndexLetter('  Bob')).toBe('B')
    expect(getContactIndexLetter('zoe')).toBe('Z')
  })

  it('数字、符号、Emoji 与空字符串统一归入 #', () => {
    // 验证非中英首字符的兜底归类
    expect(getContactIndexLetter('10086')).toBe('#')
    expect(getContactIndexLetter('_system')).toBe('#')
    expect(getContactIndexLetter('🚀 火箭')).toBe('#')
    expect(getContactIndexLetter('   ')).toBe('#')
    expect(getContactIndexLetter('')).toBe('#')
  })

  it('按 A-Z 升序与末尾 # 正确分组，并保持组内中文/英文有序', () => {
    // 构造混合中文、英文、数字与符号的联系人数组
    const contacts = [
      { id: '1', name: '赵敏' },
      { id: '2', name: '10086客服' },
      { id: '3', name: 'alice' },
      { id: '4', name: '阿花' },
      { id: '5', name: '张伟' },
      { id: '6', name: '林知夏' },
      { id: '7', name: '陈小明' },
      { id: '8', name: '杜杰' },
      { id: '9', name: '苏婉清' },
      { id: '10', name: '王芳' },
      { id: '11', name: '#公告' },
    ]
    // 执行字母分组
    const groups = groupContactsByLetter(contacts, (c) => c.name)
    // 验证分组字母顺序：A -> C -> D -> L -> S -> W -> Z -> #
    expect(groups.map((g) => g.letter)).toEqual(['A', 'C', 'D', 'L', 'S', 'W', 'Z', '#'])
    // 验证 A 组同时包含英文 alice 与中文 阿花
    expect(groups[0].items.map((c) => c.name)).toContain('alice')
    expect(groups[0].items.map((c) => c.name)).toContain('阿花')
    // 验证 Z 组包含 张伟 与 赵敏 且按拼音序 张伟 在 赵敏 前
    const zGroup = groups.find((g) => g.letter === 'Z')
    expect(zGroup?.items.map((c) => c.name)).toEqual(['张伟', '赵敏'])
    // 验证 # 组包含数字和符号联系人
    const hashGroup = groups.find((g) => g.letter === '#')
    expect(hashGroup?.items).toHaveLength(2)
  })
})
