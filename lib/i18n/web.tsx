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
export function getT(lang: Lang) {
  const tree = (lang === 'th' ? th : en) as Tree
  return (key: string): string => lookup(tree, key) ?? lookup(en as Tree, key) ?? key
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
