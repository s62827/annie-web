const names: Record<string, string> = {
  Space: '空白鍵', Escape: 'Esc', Enter: 'Enter', NumpadEnter: '數字鍵 Enter', Backspace: '退格鍵',
  ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
  NumpadAdd: '數字鍵 +', NumpadSubtract: '數字鍵 -', NumpadMultiply: '數字鍵 *', NumpadDivide: '數字鍵 /', NumpadDecimal: '數字鍵 .',
  Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
}

/** KeyboardEvent.code 換成看得懂的按鍵名稱 */
export const keyLabel = (code: string) =>
  names[code] ?? code.replace(/^Numpad(?=\d)/, '數字鍵 ').replace(/^(Key|Digit)/, '')

/** 留給瀏覽器和系統的鍵，不能拿來用 */
export const reserved = (code: string) => !code || /^(Tab|CapsLock|Control|ShiftRight|Alt|Meta|OS|ContextMenu|F\d|PrintScreen|NumLock|ScrollLock|Pause|Lang|Convert|NonConvert|KanaMode|Media|Audio|Browser|Launch)/.test(code)
