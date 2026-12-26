// Saving a text as a file, and copying it. Only a browser can do both here.
export const canSave = false;
export function saveText(_name: string, _text: string, _type: string) {}
export const copyText = async (_text: string): Promise<boolean> => false;
