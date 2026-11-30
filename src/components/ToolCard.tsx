import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { toolPath, type Tool } from '../data/tools';
import { useFavorites } from '../lib/storage';
import { ToolGlyph } from './Brand';

const HOVER: Record<Tool['category'], string> = {
  image: 'hover:shadow-[5px_5px_0_var(--color-pink)]',
  video: 'hover:shadow-[5px_5px_0_var(--color-cyan)]',
  audio: 'hover:shadow-[5px_5px_0_var(--color-sun)]',
};

export function ToolCard({ tool }: { tool: Tool }) {
  const { isFav, toggle } = useFavorites();
  const fav = isFav(tool.slug);
  return (
    <div className={`group relative panel p-4 flex gap-3.5 items-start transition-[box-shadow,border-color,transform] duration-150 hover:border-line hover:-translate-y-0.5 ${HOVER[tool.category]}`}>
      <ToolGlyph tool={tool} />
      <div className="min-w-0 flex-1 pr-7">
        <h3 className="text-[1.08rem] font-bold leading-tight">
          <Link to={toolPath(tool)} className="after:absolute after:inset-0 after:rounded-[18px] focus-visible:outline-none">{tool.title}</Link>
        </h3>
        <p className="text-[0.9rem] text-muted mt-1 leading-snug">{tool.short}</p>
      </div>
      <button
        type="button"
        onClick={() => toggle(tool.slug)}
        aria-pressed={fav}
        aria-label={fav ? `Remove ${tool.title} from favorites` : `Add ${tool.title} to favorites`}
        className="absolute right-2.5 top-2.5 z-10 icon-btn w-9 h-9"
      >
        <Star size={18} className={fav ? 'fill-sun text-sun' : 'text-muted'} strokeWidth={2.2} />
      </button>
    </div>
  );
}

export function ToolGrid({ tools }: { tools: Tool[] }) {
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((t) => <li key={t.slug}><ToolCard tool={t} /></li>)}
    </ul>
  );
}
