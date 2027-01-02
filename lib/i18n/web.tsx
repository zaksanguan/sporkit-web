import { Fragment, type ReactNode } from 'react'
import en from './web/en.json'
import th from './web/th.json'

export type Lang = 'en' | 'th'

type Tree = { [key: string]: string | Tree }

function lookup(tree: Tree, key: string): string | undefined {
  let cur: string | Tree | undefined = tree
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined
    cur = cur[part]
  }
  return typeof cur === 'string' ? cur : undefined
}

// t('landing.hero.title'): the chosen language first, English when a line has no translation yet.
export type T = (key: string, vars?: Record<string, string | number>) => string

export function getT(lang: Lang): T {
  const tree = (lang === 'th' ? th : en) as Tree
  return (key, vars) => {
    const text = lookup(tree, key) ?? lookup(en as Tree, key) ?? key
    return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text
  }
}

// Where "home" is in each language.
export const homePath = (lang: Lang) => (lang === 'th' ? '/th' : '/')

// A wheel slice or sample name (cuisine, dish, invented place) shown in the chosen language.
export function itemName(t: T, label: string): string {
  const key = `landing.spin.item.${label.toLowerCase().replace(/[^a-z]+/g, '-')}`
  const v = t(key)
  return v === key ? label : v
}

// A line can hold a few simple marks: {br:wide} {br:narrow} {br:steps} = a line break that only
// some screen widths use (same classes as before); <b>...</b> = bold; <brand>...</brand> = the orange "It".
const MARK = /(\{br:[a-z]+\}|<b>.*?<\/b>|<brand>.*?<\/brand>)/g

export function rich(text: string): ReactNode {
  return text.split(MARK).map((part, i) => {
    const br = part.match(/^\{br:([a-z]+)\}$/)
    if (br) return <br key={i} className={`br-${br[1]}`} />
    const b = part.match(/^<b>(.*)<\/b>$/)
    if (b) return <strong key={i}>{b[1]}</strong>
    const brand = part.match(/^<brand>(.*)<\/brand>$/)
    if (brand) return <span key={i} className="brand">{brand[1]}</span>
    return <Fragment key={i}>{part}</Fragment>
  })
}
