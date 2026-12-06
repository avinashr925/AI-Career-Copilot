"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy } from "lucide-react";

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code || []),
      ["className", /^language-[a-zA-Z0-9_+-]+$/],
    ],
    span: [
      ...(defaultSchema.attributes?.span || []),
      ["className", /^hljs-[a-zA-Z0-9_-]+$/],
    ],
  },
};

/**
 * Closes an unmatched trailing fenced code block while streaming so partial
 * code blocks render cleanly without breaking subsequent layout.
 */
export function stabilizeStreamingMarkdown(content: string, isStreaming = false): string {
  if (!content || !isStreaming) return content;
  const fenceMatches = content.match(/(^|\n)```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return `${content}\n\`\`\``;
  }
  return content;
}

function isSafeHref(href?: string): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function extractCodeText(node: React.ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractCodeText).join("");
  if (React.isValidElement(node) && node.props) {
    return extractCodeText((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);

  let language = "";
  if (React.isValidElement(children)) {
    const cls = String((children.props as { className?: string })?.className || "");
    const match = cls.match(/language-([a-zA-Z0-9_+-]+)/);
    if (match) language = match[1];
  }

  const rawCode = extractCodeText(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in non-secure contexts
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-slate-200 dark:border-gray-800 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px] font-mono text-slate-400">
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
          aria-label="Copy code block"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs leading-relaxed font-mono">{children}</pre>
    </div>
  );
}

export interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
  className?: string;
}

export function MarkdownRenderer({ content, isStreaming = false, className = "" }: MarkdownRendererProps) {
  const normalized = stabilizeStreamingMarkdown(content || "", isStreaming);

  return (
    <div className={`cc-markdown min-w-0 break-words text-xs sm:text-sm leading-relaxed ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          [rehypeSanitize, sanitizeSchema],
          [rehypeHighlight, { detect: false, ignoreMissing: true }],
        ]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-3 mb-1.5 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-3 mb-1.5 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-2.5 mb-1 first:mt-0">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-gray-200 mt-2 mb-1 first:mt-0">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-950 dark:text-white">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
          ul: ({ children }) => (
            <ul className="my-2 list-disc pl-5 space-y-1 [&_ul]:my-1 [&_ul]:list-[circle]">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal pl-5 space-y-1 [&_ol]:my-1">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-2 pl-3 border-l-2 border-indigo-500/70 text-slate-600 dark:text-gray-300 italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-3 border-slate-200 dark:border-gray-800" />,
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          code: ({ className: codeClassName, children, ...props }) => {
            const isBlock = Boolean(codeClassName && /language-|hljs/.test(codeClassName));
            if (isBlock) {
              return (
                <code className={codeClassName} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 font-mono text-[0.85em] border border-slate-200/80 dark:border-gray-700/80"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="my-3 w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-gray-800">
              <table className="w-full min-w-[420px] border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-50 dark:bg-gray-900/90 border-b border-slate-200 dark:border-gray-800 text-slate-700 dark:text-gray-200 font-semibold">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-200 dark:divide-gray-800">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-slate-50/70 dark:hover:bg-gray-800/40">{children}</tr>
          ),
          th: ({ children }) => <th className="py-2 px-3 whitespace-nowrap">{children}</th>,
          td: ({ children }) => <td className="py-2 px-3 align-top">{children}</td>,
          a: ({ href, children }) => {
            if (!isSafeHref(href)) {
              return <span className="underline decoration-dotted">{children}</span>;
            }
            const isExternal = href!.startsWith("http://") || href!.startsWith("https://");
            return (
              <a
                href={href}
                target={isExternal ? "_blank" : undefined}
                rel={isExternal ? "noopener noreferrer nofollow" : undefined}
                className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 hover:text-indigo-500"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
