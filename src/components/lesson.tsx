import { useMemo, useState } from 'react';
import { ChevronDown, CircleAlert, FlaskConical, Lightbulb, SquareFunction } from 'lucide-react';
import { parseBlocks, type Block } from '@/lib/markdown';
import { Fig } from '@/diagrams/registry';
import { cx } from '@/lib/util';
import { Inline, Prose } from './ui';

const BOX = {
  insight: { icon: Lightbulb, label: 'Key idea', cls: 'border-[#343962] bg-[#15172a]', ic: 'text-accent' }, mistake: { icon: CircleAlert, label: 'Common misconception', cls: 'border-[#4a3b16] bg-[#1c170b]', ic: 'text-warn' },
  example: { icon: SquareFunction, label: 'Worked example', cls: 'border-line bg-card', ic: 'text-good' }, deep: { icon: FlaskConical, label: 'Go deeper', cls: 'border-line bg-card', ic: 'text-ink2' },
} as const;
function Box({ box, title, blocks }: { box: string; title: string; blocks: Block[] }) {
  const b = BOX[box as keyof typeof BOX] ?? BOX.insight; const fold = box === 'deep'; const [open, setOpen] = useState(!fold); const head = <><b.icon size={17} className={cx('shrink-0', b.ic)} /><span className="flex-1 text-left"><span className="block text-[12px] text-ink2 leading-tight">{b.label}</span>{title && <span className="block font-semibold text-[14.5px] text-ink leading-snug"><Inline text={title} /></span>}</span></>;
  return <div className={cx('my-5 rounded-xl border', b.cls)}>{fold ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 px-4 py-3">{head}<ChevronDown size={17} className={cx('text-ink2 transition-transform', open && 'rotate-180')} /></button> : <div className="flex items-center gap-3 px-4 pt-3">{head}</div>}{open && <div className="px-4 pb-4 pt-2 [&>div>.prose]:text-[calc(15px*var(--reading))]"><Blocks blocks={blocks} /></div>}</div>;
}
export const Blocks = ({ blocks }: { blocks: Block[] }) => <>{blocks.map((b, i) => <div key={i} data-block>{b.kind === 'md' ? <Prose text={b.text} className="my-4 first:mt-0" /> : b.kind === 'fig' ? <Fig name={b.name} props={b.props} /> : <Box box={b.box} title={b.title} blocks={b.blocks} />}</div>)}</>;
export function LessonBody({ body }: { body: string }) { const blocks = useMemo(() => parseBlocks(body), [body]); return <Blocks blocks={blocks} />; }
