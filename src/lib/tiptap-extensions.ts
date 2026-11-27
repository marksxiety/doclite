import type { Extensions } from "@tiptap/core"
import { StarterKit } from "@tiptap/starter-kit"

/**
 * The single source of truth for the document schema.
 *
 * Both the Simple Editor and the server-side import parser use this list, so a
 * file import can never produce JSON that the editor cannot open.
 */
export const editorExtensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4] },
    link: {
      openOnClick: false,
      enableClickSelection: true,
    },
  }),
]
