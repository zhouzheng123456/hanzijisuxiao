export interface ApiResult<T> { code: number; msg: string; data: T }

const TOKEN_KEY = 'zxx-admin-token'
export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t)

export async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const resp = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Token': getToken(),
      ...(options.headers || {})
    }
  })
  const body = (await resp.json()) as ApiResult<T>
  if (body.code !== 0) throw new Error(body.msg || '请求失败')
  return body.data
}

export interface Word {
  id?: number; text: string; type: string; length?: number
  pinyin?: string; meaning?: string; difficulty: number
  theme?: string; province?: string; category?: string; enabled: boolean
}
export interface Poem {
  id?: number; upperLine: string; lowerLine: string; author?: string
  dynasty?: string; title?: string; theme?: string; familiarity: number
  note?: string; enabled: boolean
}
export interface LevelConfig {
  id: number; chapter: string; zone: string; levelNo: number
  boardSize: number; targetWords: number; timeLimitSec: number
  maxDifficulty: number; theme?: string; exam: boolean; enabled: boolean
}
export interface Figure {
  id?: number; name: string; dynasty: string; identity?: string
  intro?: string; rarity?: string; keyword?: string; enabled: boolean
}
export interface GeoWord {
  id?: number; province: string; category: string; text: string; enabled: boolean
}
export interface ZoneWord {
  id?: number; zone: string; category: string; text: string; enabled: boolean
}
export interface Page<T> { content: T[]; totalElements: number; totalPages: number; number: number }
