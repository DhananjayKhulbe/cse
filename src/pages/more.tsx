import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { MORE, OfflineDot } from '@/components/layout';
import { Card, PageHead } from '@/components/ui';
import { useStore } from '@/store';
import { dueCards, dueConcepts } from '@/engine/select';

export default function MorePage() { const srs = useStore((s) => s.srs); const now = Date.now(); const due = dueConcepts(srs, now).length + dueCards(srs, now).length; return <div><PageHead title="More" right={<OfflineDot />} /><Card className="divide-y divide-line">{MORE.map((n) => <Link key={n.to} to={n.to} className="flex items-center gap-3.5 px-4 h-14 active:bg-raised"><n.icon size={19} strokeWidth={1.8} className="text-ink2" /><span className="flex-1 font-medium text-[15px]">{n.label}</span>{n.to === '/review' && due > 0 && <span className="text-[13px] tnum text-[#b3baff] bg-accent-dim px-2 py-0.5 rounded-md">{due}</span>}<ChevronRight size={17} className="text-ink3" /></Link>)}</Card></div>; }
