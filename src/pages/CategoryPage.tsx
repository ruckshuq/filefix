import { CATEGORY_INFO, TOOLS, type Category } from '../data/tools';
import { ToolGrid } from '../components/ToolCard';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';

const GROUP_TITLES: Record<Category, Record<string, string>> = {
  image: { convert: 'Convert images', utility: 'Edit and inspect' },
  video: { convert: 'Convert videos', utility: 'Compress, resize and inspect' },
  audio: { convert: 'Convert audio', extract: 'Extract audio from video', utility: 'Any format' },
};

export default function CategoryPage({ category }: { category: Category }) {
  const info = CATEGORY_INFO[category];
  useSeo(`${info.title} | FileFix`, info.description, info.path);
  const tools = TOOLS.filter((t) => t.category === category);
  const groups = Object.entries(GROUP_TITLES[category]);
  return (
    <Container>
      <PageHeader title={info.name} intro={info.description} crumbs={[{ to: '/', label: 'Home' }, { label: info.name }]} />
      {groups.map(([g, title]) => {
        const list = tools.filter((t) => t.group === g);
        if (!list.length) return null;
        return (
          <section key={g} className="mt-10" aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="text-2xl font-extrabold mb-4">{title}</h2>
            <ToolGrid tools={list} />
          </section>
        );
      })}
    </Container>
  );
}
