import * as Y from "yjs";

export const TEXT_NAME = "monaco";

export function encodeState(state: Uint8Array) {
  return Buffer.from(state).toString("base64");
}

export function decodeState(value: string) {
  return new Uint8Array(Buffer.from(value, "base64"));
}

export function isValidBase64State(value: string) {
  return value.length > 0 && value.length <= 6_000_000 && /^[A-Za-z0-9+/=]+$/.test(value);
}

export function seedDocumentFromText(content: string) {
  const doc = new Y.Doc();
  if (content) doc.getText(TEXT_NAME).insert(0, content);
  return { state: encodeState(Y.encodeStateAsUpdate(doc)), version: 1 };
}

export function stateToText(stateBase64: string) {
  const doc = new Y.Doc();
  if (stateBase64) {
    try {
      Y.applyUpdate(doc, decodeState(stateBase64));
    } catch {
      // Treat an unreadable snapshot as empty; the caller re-seeds from content.
    }
  }
  return doc.getText(TEXT_NAME).toString();
}

/**
 * Rewrites the shared Y.Text inside an existing CRDT snapshot so REST saves
 * and history restores cannot be undone by an older `file_documents` row.
 * Keeping the same Y.Doc history avoids duplicating text when peers merge.
 */
export function replaceTextInState(stateBase64: string, content: string) {
  const doc = new Y.Doc();
  if (stateBase64) {
    try {
      Y.applyUpdate(doc, decodeState(stateBase64));
    } catch {
      // Start from a clean doc below.
    }
  }
  const ytext = doc.getText(TEXT_NAME);
  const current = ytext.toString();
  if (current !== content) {
    doc.transact(() => {
      if (current.length > 0) ytext.delete(0, current.length);
      if (content.length > 0) ytext.insert(0, content);
    });
  }
  const text = ytext.toString();
  const result = { state: encodeState(Y.encodeStateAsUpdate(doc)), text };
  doc.destroy();
  return result;
}

export function mergeClientUpdate(stateBase64: string, updateBase64: string) {
  const doc = new Y.Doc();
  if (stateBase64) {
    try {
      Y.applyUpdate(doc, decodeState(stateBase64));
    } catch {
      // Fall through with an empty doc.
    }
  }
  const before = encodeState(Y.encodeStateVector(doc));
  try {
    Y.applyUpdate(doc, decodeState(updateBase64));
  } catch {
    doc.destroy();
    return { valid: false as const };
  }
  const after = encodeState(Y.encodeStateVector(doc));
  const changed = before !== after;
  const text = doc.getText(TEXT_NAME).toString();
  const state = encodeState(Y.encodeStateAsUpdate(doc));
  doc.destroy();
  return { valid: true as const, changed, text, state };
}
