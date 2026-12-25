/** Breaks what someone wrote into typewriter lines, `width` letters across. */
export function typeset(text: string, width: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split("\n")) {
    let line = ""
    for (let word of paragraph.split(" ")) {
      while (word.length > width) {
        if (line) lines.push(line)
        lines.push(word.slice(0, width))
        word = word.slice(width)
        line = ""
      }
      // A space just typed at the end of a line still counts, so the next letter starts right.
      if (line && line.length + 1 + word.length > width) {
        lines.push(line)
        line = word
      } else line = line ? `${line} ${word}` : word
    }
    lines.push(line)
  }
  return lines
}
