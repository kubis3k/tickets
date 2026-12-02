import type { ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge } from "@/components/ui/badge";
import { cs } from "@/lib/i18n/cs";
import type { LegalDoc } from "@/lib/legal/load";

// Žádné rehype-raw: raw HTML z markdownu se nevykresluje.
const components: Components = {
  h2: (p) => <h2 className="mt-10 mb-3 font-display text-2xl font-extrabold" {...strip(p)} />,
  h3: (p) => <h3 className="mt-6 mb-2 text-lg font-semibold" {...strip(p)} />,
  p: (p) => <p className="my-3 leading-relaxed" {...strip(p)} />,
  ul: (p) => <ul className="my-3 list-disc space-y-1 pl-6" {...strip(p)} />,
  ol: (p) => <ol className="my-3 list-decimal space-y-1 pl-6" {...strip(p)} />,
  a: (p) => (
    <a className="text-accent underline underline-offset-4 hover:no-underline" {...strip(p)} />
  ),
  blockquote: (p) => (
    <blockquote className="my-4 border-l-4 border-line-strong pl-4 text-muted" {...strip(p)} />
  ),
  table: (p) => (
    <div className="my-4 overflow-x-auto">
      <table className="w-full min-w-[32rem] border-collapse text-left text-sm" {...strip(p)} />
    </div>
  ),
  th: (p) => <th className="border border-line-strong bg-canvas p-2 align-top font-semibold" {...strip(p)} />,
  td: (p) => <td className="border border-line-strong p-2 align-top" {...strip(p)} />,
};

/** Odstraní vlastnost `node`, kterou react-markdown předává, ať neskončí v DOM. */
function strip<T extends { node?: unknown }>(props: T): Omit<T, "node"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- `node` předává react-markdown, do DOM nepatří
  const { node: _node, ...rest } = props;
  return rest;
}

export type LegalDocumentProps = { doc: LegalDoc } & Pick<ComponentProps<"div">, "className">;

export function LegalDocument({ doc, className }: LegalDocumentProps) {
  return (
    <article className={className}>
      <header className="mb-6">
        <h1 className="font-display text-4xl font-extrabold">{doc.title}</h1>
        <div className="mt-3 text-sm text-muted">
          {doc.version !== null && doc.effectiveFrom !== null ? (
            <p>
              {cs.legal.version(doc.version)} · {cs.legal.effectiveFrom(doc.effectiveFrom)}
            </p>
          ) : (
            <Badge variant="lime">{cs.legal.draftBadge}</Badge>
          )}
        </div>
      </header>
      <div className="max-w-[70ch] text-base">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {doc.body}
        </ReactMarkdown>
      </div>
    </article>
  );
}
