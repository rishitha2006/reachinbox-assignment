import { useEffect, useRef } from 'react'
import {
  Bold,
  Italic,
  Underline,
  List,
  AlignLeft,
} from 'lucide-react'

type RichTextEditorProps = {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write your email message here...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return

    // Sync external resets without disturbing the user's cursor.
    if (editor.innerHTML !== value) {
      editor.innerHTML = value
    }
  }, [value])

  const applyFormat = (command: string) => {
    const editor = editorRef.current
    if (!editor) return

    editor.focus()
    document.execCommand(command, false)
    onChange(editor.innerHTML)
  }

  const handleInput = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML)
    }
  }

  const keepEditorSelection = (
    event: React.MouseEvent<HTMLButtonElement>
  ) => {
    // Prevent toolbar clicks from removing the selected text.
    event.preventDefault()
  }

  return (
    <div className="rich-editor-wrapper">
      <div className="editor-toolbar">
        <div className="editor-toolbar-group">
          <button
            type="button"
            title="Bold"
            aria-label="Bold"
            onMouseDown={keepEditorSelection}
            onClick={() => applyFormat('bold')}
          >
            <Bold size={17} />
          </button>

          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            onMouseDown={keepEditorSelection}
            onClick={() => applyFormat('italic')}
          >
            <Italic size={17} />
          </button>

          <button
            type="button"
            title="Underline"
            aria-label="Underline"
            onMouseDown={keepEditorSelection}
            onClick={() => applyFormat('underline')}
          >
            <Underline size={17} />
          </button>

          <span className="editor-toolbar-divider" />

          <button
            type="button"
            title="Bullet list"
            aria-label="Bullet list"
            onMouseDown={keepEditorSelection}
            onClick={() => applyFormat('insertUnorderedList')}
          >
            <List size={17} />
          </button>
        </div>

        <span className="editor-toolbar-spacer" />

        <span className="editor-toolbar-hint">
          <AlignLeft size={15} />
          Rich text
        </span>
      </div>

      <div
        ref={editorRef}
        className="rich-editor"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        role="textbox"
        aria-label="Email message"
        aria-multiline="true"
        onInput={handleInput}
      />
    </div>
  )
}