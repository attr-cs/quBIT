import type { editor as MonacoEditor } from "monaco-editor";
import * as Y from "yjs";

type AwarenessLike = {
  clientID: number;
  getStates(): Map<number, Record<string, unknown>>;
  on(event: "change", handler: () => void): void;
  off(event: "change", handler: () => void): void;
  setLocalStateField(field: string, value: unknown): void;
};

type AwarenessSelection = {
  anchor?: Y.RelativePosition;
  head?: Y.RelativePosition;
};

class CursorLabel implements MonacoEditor.IContentWidget {
  readonly allowEditorOverflow = false;
  readonly suppressMouseDown = true;
  position: MonacoEditor.IContentWidgetPosition | null = null;

  constructor(
    private readonly id: string,
    private readonly node: HTMLElement,
  ) {}

  getId() {
    return `qubit-cursor-${this.id}`;
  }

  getDomNode() {
    return this.node;
  }

  getPosition() {
    return this.position;
  }
}

/**
 * A small, dependency-light Yjs binding for Monaco. Keeping this in our code
 * means the editor can be loaded once and shared by every language worker,
 * instead of pulling a second copy of Monaco in through y-monaco.
 */
export class MonacoYBinding {
  private readonly doc: Y.Doc;
  private decorationIds: string[] = [];
  private readonly labels = new Map<number, CursorLabel>();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private applyingRemote = false;
  private destroyed = false;
  private selectionTimer: number | null = null;
  private renderFrame: number | null = null;

  constructor(
    private readonly ytext: Y.Text,
    private readonly model: MonacoEditor.ITextModel,
    private readonly editor: MonacoEditor.IStandaloneCodeEditor,
    private readonly awareness: AwarenessLike | null,
  ) {
    const doc = ytext.doc;
    if (!doc) throw new Error("The shared text is not attached to a document.");
    this.doc = doc;

    this.applyingRemote = true;
    if (model.getValue() !== ytext.toString()) model.setValue(ytext.toString());
    this.applyingRemote = false;

    const onYText = (event: Y.YTextEvent, transaction: Y.Transaction) => {
      if (transaction.local || this.destroyed) return;
      this.applyRemoteDelta(event);
    };
    ytext.observe(onYText);
    this.disposables.push({ dispose: () => ytext.unobserve(onYText) });

    const onModelChange = (event: MonacoEditor.IModelContentChangedEvent) => {
      if (this.applyingRemote || this.destroyed) return;
      const changes = [...event.changes].sort((a, b) => b.rangeOffset - a.rangeOffset);
      this.doc.transact(() => {
        for (const change of changes) {
          if (change.rangeLength > 0) ytext.delete(change.rangeOffset, change.rangeLength);
          if (change.text) ytext.insert(change.rangeOffset, change.text);
        }
      }, this);
    };
    const modelSubscription = model.onDidChangeContent(onModelChange);
    this.disposables.push(modelSubscription);

    const cursorSubscription = editor.onDidChangeCursorSelection(() => {
      if (this.destroyed || !awareness) return;
      if (this.selectionTimer) return;
      this.selectionTimer = window.setTimeout(() => {
        this.selectionTimer = null;
        this.publishSelection();
      }, 30);
    });
    this.disposables.push(cursorSubscription);

    if (awareness) {
      awareness.on("change", this.scheduleRender);
      this.disposables.push({ dispose: () => awareness.off("change", this.scheduleRender) });
      this.publishSelection();
    }
    this.renderRemoteState();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.selectionTimer) window.clearTimeout(this.selectionTimer);
    if (this.renderFrame) window.cancelAnimationFrame(this.renderFrame);
    for (const disposable of this.disposables) disposable.dispose();
    this.disposables.length = 0;
    this.model.deltaDecorations(this.decorationIds, []);
    this.decorationIds = [];
    for (const widget of this.labels.values()) this.editor.removeContentWidget(widget);
    this.labels.clear();
  }

  private applyRemoteDelta(event: Y.YTextEvent) {
    this.applyingRemote = true;
    try {
      let index = 0;
      for (const op of event.delta) {
        if (op.retain !== undefined) {
          index += op.retain;
        } else if (op.insert !== undefined) {
          const text = typeof op.insert === "string" ? op.insert : "";
          if (!text) continue;
          const position = this.model.getPositionAt(index);
          this.model.applyEdits([
            {
              range: {
                startLineNumber: position.lineNumber,
                startColumn: position.column,
                endLineNumber: position.lineNumber,
                endColumn: position.column,
              },
              text,
              forceMoveMarkers: true,
            },
          ]);
          index += text.length;
        } else if (op.delete !== undefined) {
          const start = this.model.getPositionAt(index);
          const end = this.model.getPositionAt(index + op.delete);
          this.model.applyEdits([
            {
              range: {
                startLineNumber: start.lineNumber,
                startColumn: start.column,
                endLineNumber: end.lineNumber,
                endColumn: end.column,
              },
              text: "",
            },
          ]);
        }
      }
    } finally {
      this.applyingRemote = false;
    }
    this.scheduleRender();
  }

  private publishSelection() {
    if (!this.awareness || this.destroyed) return;
    const selection = this.editor.getSelection();
    if (!selection) return;
    const anchor = this.model.getOffsetAt(selection.getStartPosition());
    const head = this.model.getOffsetAt(selection.getEndPosition());
    this.awareness.setLocalStateField("selection", {
      anchor: Y.createRelativePositionFromTypeIndex(this.ytext, anchor),
      head: Y.createRelativePositionFromTypeIndex(this.ytext, head),
    });
  }

  private scheduleRender = () => {
    if (this.renderFrame || this.destroyed) return;
    this.renderFrame = window.requestAnimationFrame(() => {
      this.renderFrame = null;
      this.renderRemoteState();
    });
  };

  private renderRemoteState() {
    if (this.destroyed || !this.awareness) return;
    const alive = new Set<number>();
    const next: MonacoEditor.IModelDeltaDecoration[] = [];
    for (const [clientId, state] of this.awareness.getStates()) {
      if (clientId === this.awareness.clientID) continue;
      const user = state.user as { id?: string; name?: string; color?: string } | undefined;
      const selection = state.selection as AwarenessSelection | undefined;
      if (!user?.name || !selection?.anchor || !selection.head) continue;
      const anchor = Y.createAbsolutePositionFromRelativePosition(selection.anchor, this.doc);
      const head = Y.createAbsolutePositionFromRelativePosition(selection.head, this.doc);
      if (!anchor || !head || anchor.type !== this.ytext || head.type !== this.ytext) continue;
      alive.add(clientId);
      const color = normalizeColor(user.color);
      const startIndex = Math.min(anchor.index, head.index);
      const endIndex = Math.max(anchor.index, head.index);
      const start = this.model.getPositionAt(startIndex);
      const end = this.model.getPositionAt(endIndex);
      const headPosition = this.model.getPositionAt(head.index);

      if (startIndex !== endIndex) {
        next.push({
          range: {
            startLineNumber: start.lineNumber,
            startColumn: start.column,
            endLineNumber: end.lineNumber,
            endColumn: end.column,
          },
          options: {
            className: "qubit-remote-selection",
            hoverMessage: { value: user.name },
          },
        });
      }
      next.push({
        range: {
          startLineNumber: headPosition.lineNumber,
          startColumn: headPosition.column,
          endLineNumber: headPosition.lineNumber,
          endColumn: headPosition.column,
        },
        options: {
          className: "qubit-remote-caret",
          hoverMessage: { value: user.name },
          beforeContentClassName: "qubit-remote-caret-mark",
        },
      });

      let label = this.labels.get(clientId);
      if (!label) {
        const node = document.createElement("div");
        node.className = "qubit-cursor-label";
        node.setAttribute("aria-hidden", "true");
        label = new CursorLabel(`${clientId}`, node);
        this.editor.addContentWidget(label);
        this.labels.set(clientId, label);
      }
      label.getDomNode().textContent = user.name;
      label.getDomNode().style.setProperty("--cursor-color", color);
      label.position = {
        position: {
          lineNumber: headPosition.lineNumber,
          column: headPosition.column,
        },
        preference: [1, 2] as unknown as MonacoEditor.ContentWidgetPositionPreference[],
      };
      this.editor.layoutContentWidget(label);
    }

    for (const [clientId, label] of this.labels) {
      if (alive.has(clientId)) continue;
      this.editor.removeContentWidget(label);
      this.labels.delete(clientId);
    }
    this.decorationIds = this.model.deltaDecorations(this.decorationIds, next);
  }
}

function normalizeColor(color: string | undefined) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : "#D8FF3E";
}
