import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router';
import { TriangleAlert } from 'lucide-react';
import { Shell } from '@/components/layout';
import { Empty, Spinner, btn } from '@/components/ui';
import { useStore } from '@/store';
import Dashboard from '@/pages/dashboard';

const L = <K extends string>(f: () => Promise<Record<K, React.ComponentType>>, k: K) => lazy(() => f().then((m) => ({ default: m[k] })));
const lib = () => import('@/pages/library'); const detail = () => import('@/pages/detail'); const coll = () => import('@/pages/collections'); const rev = () => import('@/pages/review'); const lab = () => import('@/pages/lab'); const ref = () => import('@/pages/reference');
const Library = lazy(lib); const Book = L(lib, 'BookPage'); const Chapter = L(lib, 'ChapterPage'); const Lesson = lazy(() => import('@/pages/lesson')); const Practice = lazy(() => import('@/pages/practice')); const Bank = lazy(() => import('@/pages/bank'));
const Session = lazy(() => import('@/pages/session')); const Report = lazy(() => import('@/pages/report')); const Review = lazy(rev); const Cards = L(rev, 'CardsPage'); const Mistakes = L(coll, 'MistakesPage'); const Bookmarks = L(coll, 'BookmarksPage'); const Notes = L(coll, 'NotesPage');
const Analytics = lazy(() => import('@/pages/analytics')); const Concept = L(detail, 'ConceptPage'); const QuestionP = L(detail, 'QuestionPage'); const Attempt = L(detail, 'AttemptPage'); const Mastery = L(detail, 'MasteryPage'); const Summary = L(detail, 'SummaryPage');
const Lab = lazy(lab); const Sim = L(lab, 'SimPage'); const Reference = lazy(ref); const Sheet = L(ref, 'SheetPage'); const Settings = lazy(() => import('@/pages/settings')); const More = lazy(() => import('@/pages/more'));

/** A crash in one page must never look like lost data. */
class GuardBase extends Component<{ children: ReactNode; at: string }, { e?: Error }> {
  state: { e?: Error } = {}; static getDerivedStateFromError(e: Error) { return { e }; }
  /** Moving on to another page gives it a fresh chance. */
  componentDidUpdate(prev: { at: string }) { if (prev.at !== this.props.at && this.state.e) this.setState({ e: undefined }); }
  render() { return this.state.e ? <div className="p-6 max-w-lg mx-auto"><Empty icon={TriangleAlert} title="This page failed to open" action={<><button type="button" className={btn('primary')} onClick={() => location.reload()}>Reload</button><a className={btn()} href="#/" onClick={() => this.setState({ e: undefined })}>Dashboard</a></>}>Your progress is saved and unaffected.<code className="block mt-3 text-[12px] text-ink3 break-words">{this.state.e.message}</code></Empty></div> : this.props.children; }
}
const Guard = ({ children }: { children: ReactNode }) => <GuardBase at={useLocation().pathname}>{children}</GuardBase>;

export default function App() {
  const ready = useStore((s) => s.ready); const scale = useStore((s) => s.settings.fontScale); const still = useStore((s) => s.settings.reducedMotion);
  useEffect(() => { document.documentElement.style.setProperty('--reading', String(scale)); }, [scale]); useEffect(() => { document.documentElement.classList.toggle('reduce-motion', still); }, [still]);
  if (!ready) return <div className="min-h-dvh grid place-items-center"><Spinner /></div>;
  const w = (n: ReactNode) => <Guard><Suspense fallback={<Spinner />}>{n}</Suspense></Guard>;
  return <HashRouter><Guard><Routes>
    <Route path="/session/:id" element={w(<Session />)} />
    <Route element={<Shell />}>
      <Route path="/" element={w(<Dashboard />)} /><Route path="/library" element={w(<Library />)} /><Route path="/book/:id" element={w(<Book />)} /><Route path="/chapter/:id" element={w(<Chapter />)} /><Route path="/chapter/:id/summary" element={w(<Summary />)} /><Route path="/lesson/:id" element={w(<Lesson />)} />
      <Route path="/practice" element={w(<Practice />)} /><Route path="/bank" element={w(<Bank />)} /><Route path="/session/:id/report" element={w(<Report />)} /><Route path="/review" element={w(<Review />)} /><Route path="/cards" element={w(<Cards />)} /><Route path="/mistakes" element={w(<Mistakes />)} /><Route path="/bookmarks" element={w(<Bookmarks />)} /><Route path="/notes" element={w(<Notes />)} />
      <Route path="/analytics" element={w(<Analytics />)} /><Route path="/mastery" element={w(<Mastery />)} /><Route path="/concept/:id" element={w(<Concept />)} /><Route path="/question/:id" element={w(<QuestionP />)} /><Route path="/attempt/:id" element={w(<Attempt />)} /><Route path="/lab" element={w(<Lab />)} /><Route path="/lab/:slug" element={w(<Sim />)} /><Route path="/reference" element={w(<Reference />)} /><Route path="/reference/:slug" element={w(<Sheet />)} />
      <Route path="/settings" element={w(<Settings />)} /><Route path="/more" element={w(<More />)} /><Route path="*" element={<Empty icon={TriangleAlert} title="Page not found" action={<Link to="/" className={btn()}>Dashboard</Link>} />} />
    </Route></Routes></Guard></HashRouter>;
}
