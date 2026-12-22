import { Highlight, type PrismTheme } from "prism-react-renderer"

/** Token colours come from CSS (`.code-view .token.*`), so light and dark themes both work. */
const NO_THEME: PrismTheme = { plain: {}, styles: [] }

/**
 * Read-only code with Python syntax highlighting. Tokens render as React text,
 * so model output is never injected as HTML.
 */
export function CodeView({
  code,
  language = "python",
  label,
}: {
  code: string
  language?: "python" | "markup"
  label: string
}) {
  return (
    <Highlight code={code.replace(/\n$/, "")} language={language} theme={NO_THEME}>
      {({ tokens, getLineProps, getTokenProps }) => (
        <pre
          className="code-view max-h-[32rem] overflow-auto rounded-xl bg-field p-3 font-mono text-[12.5px] leading-relaxed ring-1 ring-input"
          tabIndex={0}
          aria-label={label}
          data-testid="code-view"
        >
          <code>
            {tokens.map((line, i) => {
              const lineProps = getLineProps({ line })
              return (
                <div key={i} {...lineProps} className="table-row">
                  <span
                    className="table-cell pr-3 text-right text-muted-foreground/60 select-none"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <span className="table-cell whitespace-pre">
                    {line.map((token, j) => {
                      return <span key={j} {...getTokenProps({ token })} />
                    })}
                  </span>
                </div>
              )
            })}
          </code>
        </pre>
      )}
    </Highlight>
  )
}
