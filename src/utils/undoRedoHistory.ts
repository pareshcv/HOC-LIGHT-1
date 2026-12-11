export interface UndoRedoHistory<T> {
  begin(snapshot: T): void;
  end(): void;
  record(snapshot: T): void;
  undo(current: T): T | null;
  redo(current: T): T | null;
  reset(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}

/** Bounded undo/redo history with optional grouping for continuous gestures. */
export function createUndoRedoHistory<T>(limit = 20): UndoRedoHistory<T> {
  const capacity = Math.max(1, Math.floor(limit));
  const undoStack: T[] = [];
  const redoStack: T[] = [];
  let transactionSnapshot: T | undefined;
  let transactionChanged = false;

  const pushBounded = (stack: T[], value: T) => {
    stack.push(value);
    if (stack.length > capacity) stack.splice(0, stack.length - capacity);
  };

  const end = () => {
    if (transactionSnapshot === undefined) return;
    if (transactionChanged) {
      pushBounded(undoStack, transactionSnapshot);
      redoStack.length = 0;
    }
    transactionSnapshot = undefined;
    transactionChanged = false;
  };

  return {
    begin(snapshot) {
      if (transactionSnapshot === undefined) {
        transactionSnapshot = snapshot;
        transactionChanged = false;
      }
    },
    end,
    record(snapshot) {
      if (transactionSnapshot !== undefined) {
        transactionChanged = true;
        return;
      }
      pushBounded(undoStack, snapshot);
      redoStack.length = 0;
    },
    undo(current) {
      end();
      const previous = undoStack.pop();
      if (previous === undefined) return null;
      pushBounded(redoStack, current);
      return previous;
    },
    redo(current) {
      end();
      const next = redoStack.pop();
      if (next === undefined) return null;
      pushBounded(undoStack, current);
      return next;
    },
    reset() {
      undoStack.length = 0;
      redoStack.length = 0;
      transactionSnapshot = undefined;
      transactionChanged = false;
    },
    canUndo: () => undoStack.length > 0 || (transactionSnapshot !== undefined && transactionChanged),
    canRedo: () => redoStack.length > 0
  };
}
