import type { Code } from './currencies'

// 本地打包用到的旗帜，离线或系统缺少国旗 Emoji 时也能正常显示。
const flags = import.meta.glob<string>(
  '../node_modules/flag-icons/flags/1x1/{cn,us,eu,jp,hk,gb,au,ca,kr,sg,tw,mo,th,my,vn,id,ph,in,nz,ch,ae,sa,qa,tr,ru,br,mx,za,se,dk,no,pl,cz,hu,ro,is,il,eg,kw,bh,om,np,lk,pk,bd,kh,la,mm,kz,mn,ar,cl,co,pe,ma,ua,ge,rs,jo}.svg',
  { eager: true, query: '?url', import: 'default' },
)

export function Flag({ code }: { code: Code }) {
  const country = code.slice(0, 2).toLowerCase()
  return <img className="flag" alt="" draggable={false}
    src={flags[`../node_modules/flag-icons/flags/1x1/${country}.svg`]} />
}
