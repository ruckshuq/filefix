import { Link } from 'react-router-dom';
import { Trash2, X } from 'lucide-react';
import { Container, PageHeader } from '../components/ui';
import { useSeo } from '../lib/seo';
import { clearHistory, removeHistory, useHistory } from '../lib/storage';
import { formatBytes, sizeChange } from '../lib/format';
import { toolBySlug, toolPath } from '../data/tools';

export default function History() {
  useSeo('Conversion history – FileFix', 'Your recent FileFix conversions, stored only in this browser.', '/history', { noindex: true });
  const list = useHistory();
  return (
    <Container>
      <PageHeader title="Your history" crumbs={[{ to: '/', label: 'Home' }, { label: 'History' }]}
        intro="A list of what you converted, kept only in this browser. We save names, formats, sizes and dates – never the files themselves.">
        {list.length > 0 && (
          <button type="button" className="btn btn-secondary btn-sm mt-5" onClick={() => { if (window.confirm('Clear your whole conversion history?')) clearHistory(); }}>
            <Trash2 size={16} /> Clear history
          </button>
        )}
      </PageHeader>
      {list.length === 0 ? (
        <div className="panel p-6">
          <p className="text-muted">Nothing here yet. Finished conversions will appear in this list.</p>
          <Link to="/tools" className="btn btn-primary mt-4">Pick a tool</Link>
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-[0.95rem] min-w-[640px]">
            <thead className="text-muted border-b-2 border-hair">
              <tr>
                <th scope="col" className="p-3 font-semibold">File</th>
                <th scope="col" className="p-3 font-semibold">Tool</th>
                <th scope="col" className="p-3 font-semibold">Result</th>
                <th scope="col" className="p-3 font-semibold">Size</th>
                <th scope="col" className="p-3 font-semibold">When</th>
                <th scope="col" className="p-3"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hair">
              {list.map((h) => {
                const t = toolBySlug(h.tool);
                const ch = sizeChange(h.inputSize, h.outputSize);
                return (
                  <tr key={h.id}>
                    <td className="p-3 max-w-[220px] truncate font-semibold" title={h.inputName}>{h.inputName}</td>
                    <td className="p-3">{t ? <Link to={toolPath(t)} className="text-link underline underline-offset-2">{h.toolTitle}</Link> : h.toolTitle}</td>
                    <td className="p-3 max-w-[200px] truncate" title={h.outputName}>{h.inputFormat} to {h.outputFormat}</td>
                    <td className="p-3 whitespace-nowrap">{formatBytes(h.inputSize)} to {formatBytes(h.outputSize)}{ch && <span className={`ml-1 font-semibold ${ch.smaller ? 'text-success' : 'text-warn'}`}>({ch.label})</span>}</td>
                    <td className="p-3 whitespace-nowrap text-muted">{new Date(h.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="p-3"><button type="button" className="icon-btn w-9 h-9" aria-label={`Remove ${h.inputName} from history`} onClick={() => removeHistory(h.id)}><X size={16} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Container>
  );
}
