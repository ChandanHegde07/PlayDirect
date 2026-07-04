/**
 * Minimal parser for Valve's KeyValues ("VDF") text format, sufficient for
 * reading libraryfolders.vdf and appmanifest_*.acf. Not a full spec
 * implementation (no #include / #base macros) since Steam doesn't use those
 * in these particular files.
 */
export type VdfNode = { [key: string]: string | VdfNode };

export function parseVdf(text: string): VdfNode {
  let i = 0;

  function skipWhitespaceAndComments() {
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
        i++;
      } else if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i++;
      } else {
        break;
      }
    }
  }

  function readQuotedString(): string {
    // assumes text[i] === '"'
    i++; // consume opening quote
    let out = '';
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\' && i + 1 < text.length) {
        out += text[i + 1];
        i += 2;
      } else {
        out += text[i];
        i++;
      }
    }
    i++; // consume closing quote
    return out;
  }

  function readObject(): VdfNode {
    const node: VdfNode = {};
    while (true) {
      skipWhitespaceAndComments();
      if (i >= text.length) break;
      if (text[i] === '}') {
        i++;
        break;
      }
      if (text[i] !== '"') {
        // Unexpected token; bail to avoid an infinite loop on malformed input.
        i++;
        continue;
      }
      const key = readQuotedString();
      skipWhitespaceAndComments();
      if (text[i] === '{') {
        i++;
        node[key] = readObject();
      } else if (text[i] === '"') {
        node[key] = readQuotedString();
      } else {
        // malformed entry, skip token
        i++;
      }
    }
    return node;
  }

  skipWhitespaceAndComments();
  return readObject();
}
