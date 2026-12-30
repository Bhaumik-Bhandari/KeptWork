import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { JUDGE_PITCH_LINE, VS_AI_ROWS } from './sections_data';

export function KeptworkVsAi() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JUDGE_PITCH_LINE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="kw-tray">
        <div className="kw-card overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <th className="py-3.5 pl-5 pr-4 whitespace-nowrap">Question</th>
                <th className="px-4 py-3.5">Just asking an AI chatbot</th>
                <th className="px-4 py-3.5 text-[#0f5f7a]">Using Keptwork</th>
                <th className="py-3.5 pl-4 pr-5">Why it matters</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {VS_AI_ROWS.map((row) => (
                <tr key={row.topic} className="align-top hover:bg-zinc-50/70 transition-colors">
                  <td className="py-3.5 pl-5 pr-4 text-xs font-semibold text-zinc-900 whitespace-nowrap">
                    {row.topic}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-zinc-600">
                    {row.aiChat}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed font-medium text-zinc-900">
                    {row.keptwork}
                  </td>
                  <td className="py-3.5 pl-4 pr-5 text-xs leading-relaxed text-zinc-500">
                    {row.whyItMatters}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="kw-tray">
        <div className="kw-card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="max-w-3xl space-y-1">
            <p className="text-xs font-semibold text-[#0f5f7a]">One-line pitch for judges</p>
            <p className="text-sm leading-relaxed text-zinc-800">&ldquo;{JUDGE_PITCH_LINE}&rdquo;</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            aria-live="polite"
            className="kw-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy pitch line'}
          </button>
        </div>
      </div>
    </div>
  );
}
