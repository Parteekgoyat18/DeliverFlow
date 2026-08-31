import { Fragment } from "react";

/**
 * Just enough markdown support for what Claude actually produces in these
 * narrow chat bubbles — **bold** spans and line breaks — so a reply doesn't
 * show up as literal "**text**" asterisks. Deliberately not a full markdown
 * renderer (no tables/headers/links): the system prompts steer both
 * assistants away from anything wider than an ~85%-width bubble can show.
 */
export function FormattedMessageText({ text }) {
  if (!text) return null;
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, lineIndex) => (
        <Fragment key={lineIndex}>
          {lineIndex > 0 && <br />}
          {renderBoldSpans(line)}
        </Fragment>
      ))}
    </>
  );
}

function renderBoldSpans(line) {
  const segments = line.split(/(\*\*[^*]+\*\*)/g).filter((segment) => segment !== "");
  return segments.map((segment, index) =>
    segment.startsWith("**") && segment.endsWith("**") ? (
      <strong key={index}>{segment.slice(2, -2)}</strong>
    ) : (
      <Fragment key={index}>{segment}</Fragment>
    )
  );
}
