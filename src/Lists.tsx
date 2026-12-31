import { useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type Modifier } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, CircleMinus, Menu, Pin, Plus, Search, X } from 'lucide-react'
import { codes, currencies, matches, type Code } from './currencies'
import { Flag } from './Flag'
import { Sheet } from './Sheet'
import type { Rates } from './money'

type ListProps = { list: Code[]; save: (list: Code[]) => void; close: () => void }

// 纵向排序策略只负责其他行的让位。拖动中的行及碰撞检测也必须锁定在原始横坐标。
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

export function SearchBox({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return <label className="search">
    <Search size={19}/>
    <input type="text" placeholder="搜索货币名称或代码" value={value} autoComplete="off"
      onChange={event => onChange(event.target.value)} />
    {value && <button aria-label="清除搜索" onClick={() => onChange('')}><X size={18}/></button>}
  </label>
}

export function Picker({ list, rates, save, close }: ListProps & { rates: Rates }) {
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<Code[]>([])
  const visible = codes.filter(code => matches(code, search))
  return <Sheet title="添加货币" onClose={close} className="picker" action={
    <button className="primary" disabled={!chosen.length} onClick={() => save([...list, ...chosen])}>
      添加{chosen.length ? ' ' + chosen.length : ''}
    </button>}>
    <SearchBox value={search} onChange={setSearch}/>
    <div className="scroll">
      {visible.map(code => {
        const added = list.includes(code)
        const selected = chosen.includes(code)
        return <button className="option" key={code} disabled={added || !rates[code]}
          aria-pressed={selected} onClick={() => setChosen(selected
            ? chosen.filter(item => item !== code) : [...chosen, code])}>
          <Flag code={code}/><b>{code}</b><span>{currencies[code].name}</span>
          <span className="tail">{added ? '已添加' : !rates[code] ? '暂无汇率'
            : selected ? <Check className="accent"/> : <Plus/>}</span>
        </button>
      })}
      {!visible.length && <p className="empty">没有找到匹配的货币</p>}
    </div>
  </Sheet>
}

function SortRow({ code, remove, minimum, pinned }: { code: Code; remove: () => void; minimum: boolean; pinned: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: code })
  return <div className={'option sort' + (isDragging ? ' moving' : '')} ref={setNodeRef}
    style={{ transform: CSS.Transform.toString(transform), transition }}>
    <button disabled={minimum} aria-label={'移除 ' + code} onClick={remove}><CircleMinus size={20}/></button>
    <Flag code={code}/><b>{code}</b><span>{currencies[code].name}</span>
    {pinned && <Pin size={14} className="accent" aria-label="已置顶"/>}
    <button className="grip" {...attributes} {...listeners} aria-label={'拖动排序 ' + code}>
      <Menu/>
    </button>
  </div>
}

export function Manager({ list, pinned, save, close }: ListProps & { pinned: Code[] }) {
  const [draft, setDraft] = useState(list)
  const [error, setError] = useState('')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: { y: 4 } } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  function finish() {
    try { save(draft) }
    catch (err) { setError((err as Error).message) }
  }
  return <Sheet title="管理货币" onClose={close}
    action={<button className="primary" onClick={finish}>完成</button>}>
    <p className="hint">{pinned.length ? '置顶和普通货币可分别排序，长按主页货币可取消置顶。' : '拖动右侧手柄调整顺序，至少保留两种货币。'}</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="scroll">
      <DndContext sensors={sensors} modifiers={[verticalOnly]} collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id) {
            // 跨组拖动只移动到本组边界，防止排序意外改变置顶状态。
            const source = active.id as Code
            const boundary = draft.filter(code => pinned.includes(code)).length
            const target = draft.indexOf(over.id as Code)
            const index = pinned.includes(source) ? Math.min(boundary - 1, target) : Math.max(boundary, target)
            setDraft(arrayMove(draft, draft.indexOf(source), index))
          }
        }}>
        <SortableContext items={draft} strategy={verticalListSortingStrategy}>
          {draft.map(code => <SortRow key={code} code={code} pinned={pinned.includes(code)} minimum={draft.length <= 2}
            remove={() => setDraft(draft.filter(item => item !== code))}/>)}
        </SortableContext>
      </DndContext>
    </div>
  </Sheet>
}
