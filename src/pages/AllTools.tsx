import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { CATEGORY_INFO, STATIC_PAGES, TOOLS, searchTools, type Category } from '../data/tools';
import { ToolGrid } from '../components/ToolCard';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { useFavorites } from '../lib/storage';

type Filter = 'all' | Category | 'favorites';

export default function AllTools() {
  const page = STATIC_PAGES.find((p) => p.path === '/tools')!;
  useSeo(page.title, page.description, '/tools');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const { favs } = useFavorites();
  const list = useMemo(() => {
    let l = q.trim() ? searchTools(q, 100) : TOOLS;
    if (filter === 'favorites') l = l.filter((t) => favs.includes(t.slug));
    else if (filter !== 'all') l = l.filter((t) => t.category === filter);
    return l;
  }, [q, filter, favs]);

  const filters: { v: Filter; label: string }[] = [
    { v: 'all', label: `All (${TOOLS.length})` },
    ...(['image', 'video', 'audio'] as Category[]).map((c) => ({ v: c as Filter, label: CATEGORY_INFO[c].name })),
    { v: 'favorites', label: `Favorites (${favs.length})` },
  ];

  return (
    <Container>
      <PageHeader title="All tools" intro={`${TOOLS.length} converters and utilities. All free, all running privately in your browser.`} crumbs={[{ to: '/', label: 'Home' }, { label: 'All tools' }]} />
      <div className="flex flex-col md:flex-row gap-4 md:items-center mb-8">
        <label className="flex items-center gap-2 h-12 px-4 rounded-full border-2 border-line bg-bg md:w-[360px]">
          <Search size={19} className="text-muted" aria-hidden="true" />
          <span className="sr-only">Filter tools</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter, e.g. “wav” or “compress”" className="flex-1 bg-transparent outline-none placeholder:text-muted" />
        </label>
        <div className="seg" role="group" aria-label="Category">
          {filters.map((f) => <button key={f.v} type="button" aria-pressed={filter === f.v} onClick={() => setFilter(f.v)}>{f.label}</button>)}
        </div>
      </div>
      {list.length ? <ToolGrid tools={list} /> : (
        <p className="panel p-6 text-muted">{filter === 'favorites' && !favs.length ? 'No favorites yet. Tap the star on any tool to pin it here.' : `No tools match “${q}”.`}</p>
      )}
    </Container>
  );
}
