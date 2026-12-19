// 流亡鑑價個人版:查價歷史(web/ea/history.ts)
import { beforeEach, describe, expect, it } from 'vitest'
import { EA_HISTORY_MAX, eaClearHistory, eaHistory, eaRecord } from '../src/web/ea/history'

const e = (name: string, price = '1 divine') => ({ name, price, total: 10 })

describe('查價歷史', () => {
  beforeEach(() => eaClearHistory())

  it('新的在最前面', () => {
    eaRecord(e('A'), 1_000)
    eaRecord(e('B'), 2_000)
    expect(eaHistory.value.map(x => x.name)).toEqual(['B', 'A'])
  })

  it('同物品同價格 60 秒內不重記,超過或價格不同才記', () => {
    eaRecord(e('A'), 0)
    eaRecord(e('A'), 30_000)
    eaRecord(e('A', '2 divine'), 31_000)
    eaRecord(e('A', '2 divine'), 100_000)
    expect(eaHistory.value.length).toBe(3)
  })

  it(`最多 ${EA_HISTORY_MAX} 筆;空名稱或空價格不記`, () => {
    for (let i = 0; i < EA_HISTORY_MAX + 5; i++) eaRecord(e(`I${i}`), i)
    eaRecord(e(''), 999)
    eaRecord({ name: 'X', price: '', total: 0 }, 999)
    expect(eaHistory.value.length).toBe(EA_HISTORY_MAX)
    expect(eaHistory.value[0].name).toBe(`I${EA_HISTORY_MAX + 4}`)
  })
})
