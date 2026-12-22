let pendingDroppedFile: File | null = null;

export function setPendingDroppedFile(file: File | null) {
  pendingDroppedFile = file;
}

export function consumePendingDroppedFile(): File | null {
  const file = pendingDroppedFile;
  pendingDroppedFile = null;
  return file;
}
